# SoraScan AI 開発者向け詳細リファレンス

本書は [AGENTS.md](../AGENTS.md) を補完する詳細リファレンスです。AI エージェントが機能追加・バグ修正・リファクタリングを行う際に、コードベース全体を毎回全読せずとも安全に変更箇所を特定できるよう、モジュール責務・データ仕様・変更レシピ・検証手順をまとめています。

---

## 1. モジュール依存関係と責務マップ

アプリ本体は `index.html` から `js/app.js` を Native ES Module としてロードする単一エントリーポイント構成です。

```mermaid
graph LR
    HTML[index.html] -->|type=module| APP[js/app.js<br/>SoraScanApp]
    HTML -->|CDN global| TESS[Tesseract.js v7]
    HTML -->|CDN global| JSQR[jsQR 1.4.0]
    HTML -->|CDN global| QRC[QRCode 1.5.3]

    APP --> STORAGE[js/storage.js<br/>Storage / DEFAULT_CAMPAIGNS]
    APP --> SCANNER[js/scanner.js<br/>ScannerEngine]
    APP --> SIM[js/simulator.js<br/>TicketSimulator]
    APP --> BM[js/bookmarklet.js<br/>BookmarkletEngine]

    SCANNER -.->|global| TESS
    SCANNER -.->|global| JSQR
    SCANNER -.->|fetch BYOK| GEMINI[Gemini 3.5 Flash-Lite API]
    SIM -.->|global| QRC
```

### 各モジュールの公開 API と責務

#### `js/app.js`（約 2,100 行 / `class SoraScanApp`）
UI 全体・イベントハンドラ・状態遷移を統括します（`DOMContentLoaded` でインスタンス化）。主な責務ブロック：

| 領域 | 主なメソッド |
| :--- | :--- |
| 初期化・タブ切替 | `initElements`, `initScanner`, `initPWA`, `loadInitialData`, `initEventListeners`, `switchTab` |
| スキャン・OCR | `handleQRResult`, `executeOCRFromCamera`, `executeOCRFromFile`, `handleOCRResult`, `updateScannerStatus` |
| 確認モーダル・1文字修正 | `openConfirmModal`, `validateModalDuplicate`, `renderCharPicker`, `saveModalRecord` |
| 一覧・作品管理 | `renderList`, `renderCampaignSelectors`, `openCampaignsModal`, `saveCampaignRecord`, `executeAutoScanCampaignFromCamera`, `executeAutoScanCampaignFromFile` |
| 模擬チケットテスト | `regenerateMockTicket`, `scanCurrentMockTicket` |
| 自動応募・シーケンサー | `initAutoApply`, `openAutoApplyModal`, `updateAutoApplyView`, `copyTinyBookmarkletCode`, `copyBookmarkletCode`, `applySyncSerials`, `startSequencer`, `advanceSequencerStep`, `handleSequencerFocusReturn` |
| 一括登録・写真一括 OCR | `openBatchImportModal`, `updateBatchImportSuffixBadge`, `updateBatchImportAnalysis`, `pasteClipboardToBatchImport`, `executeBatchImport`, `saveQuickGeminiKey`, `executeBatchPhotoOCR` |
| ユーティリティ | `showToast`, `escapeHtml` |

#### `js/scanner.js`（約 1,315 行 / `export class ScannerEngine`）
定数 `GEMINI_MODEL = 'gemini-3.5-flash-lite'` を保持し、カメラ・前処理・OCR・QR・Gemini 解析を担当します。

| 領域 | 主なメソッド |
| :--- | :--- |
| カメラ・ライト | `startCamera`, `stopCamera`, `toggleTorch` |
| QR 連続検知 | `startQRScanning`, `stopQRScanning`, `_scanQRFrame` |
| 単一券 OCR・前処理 | `initTesseract`, `captureAndRecognize`, `preprocessImage`, `estimateSkewAngle` |
| 券面からの作品情報抽出 | `extractCampaignInfo`（上部作品名 + 右下 QR URL + サフィックス推定） |
| Gemini Vision 解析 | `recognizeWithGemini`（単一）, `_prepareImageBase64ForMultiOcr`, `recognizeMultipleSerialsWithGemini`（複数一括 JSON 出力） |
| 端末内一括 OCR フォールバック | `recognizeMultipleSerialsWithTesseract` |
| 抽出・サフィックス補正 | `isSuffixNearMatch`, `extractSerialFromText`, `parseCandidateSerials`, `substituteChar` |
| フィードバック | `triggerSuccessEffect`（Web Audio API + Vibration API） |

#### `js/storage.js`（約 900 行 / `export const Storage`, `export const DEFAULT_CAMPAIGNS`）
`localStorage` への全アクセスを集約します。

| 領域 | 主なメソッド |
| :--- | :--- |
| 作品（Campaign）管理 | `getCampaigns`, `saveCampaigns`, `getActiveCampaignId`, `getActiveCampaign`, `setActiveCampaignId`, `addCampaign`, `updateCampaign`, `deleteCampaign`, `getCampaignSuffix`, `normalizeSuffix`, `inferAndSaveCampaignSuffix` |
| シリアル CRUD・一括登録 | `getAll`, `getById`, `checkDuplicate`, `add`, `parseBatchSerials`, `batchAdd`, `update`, `remove`, `batchUpdateStatus`, `batchDelete`, `getUnused`, `markSerialsAsUsedByCode`, `consumeNextUnused`, `getStats` |
| 正規化・URL 安全化 | `normalizeSerial`, `formatSerialForDisplay`, `sanitizeUrl`, `getDirectRegistrationUrl` |
| 入出力・設定 | `exportAsText`, `exportAsCSV`（UTF-8 BOM 付）, `exportAsJSON`, `importJSON`, `getSettings`, `saveSettings` |

#### `js/bookmarklet.js`（約 550 行 / `export class BookmarkletEngine`）
応募サイト（forTUNE meets 等）のコンテキストで動作する `javascript:...` コードを動的生成します。
- `BookmarkletEngine.generateTinyCode(serials, campaignInfo)`: Android Chrome 向け超軽量版（約 800 文字・1KB 未満を目標。最大 10 件の一括入力・枠追加に対応）
- `BookmarkletEngine.generateCode(serials, campaignInfo)`: フローティング操作バー・連続登録（Auto-Run）付きのフル機能版

#### `js/simulator.js`（約 170 行 / `export const TicketSimulator`）
- `generateRandomSerial(suffix)`: テスト用 14 桁シリアル生成
- `renderTicket(options)`: 実物レイアウトに近い模擬応募券を Canvas へ描画（QR コード含む）

---

## 2. UI 構造とデザイントークン

### `index.html` の主要パネル・モーダル ID
- **メインビュー（`.view-panel`）**:
  - `#viewList` — シリアル一覧（**初期表示 `active`**）
  - `#viewScanner` — カメラ / 写真スキャン
  - `#viewSimulator` — 模擬券テスト
- **モーダル（`.modal-backdrop`）**:
  - `#modalConfirm` — スキャン結果確認・1 文字ピンポイント修正・保存
  - `#modalSettings` — 設定（音・振動・連続スキャン・Gemini API キー・JSON バックアップ/復元・全削除）
  - `#modalCampaigns` — 作品（シングル・アルバム）管理・券面スマート自動抽出
  - `#modalAutoApply` — 応募サイト自動登録アシスタント（ブックマークレット / シーケンサー）
  - `#modalBatchImport` — シリアル一括登録 & 机に並べた写真からの一括 OCR
  - `#modalUsageGuide` — 3ステップ使い方ガイド（サイト登録・読取・応募の各画面へのダイレクト遷移付き）

### `css/style.css` の主要 CSS 変数（`:root`）
新規 UI を追加する際は、以下のトークンを利用して世界観を統一してください。
- ブランドカラー: `--sky-blue-light: #BAE6FD`, `--sky-blue: #7CC7E8`, `--sky-blue-vivid: #1EA7E1`, `--sky-blue-deep: #0B6EBA`, `--sun-yellow: #FFCE54`, `--sun-orange: #F59E0B`
- サーフェス・グラス: `--navy-darkest: #070D18`, `--navy-deep: #0D1A30`, `--navy-surface: rgba(18, 33, 60, 0.75)`, `--glass-bg`, `--glass-border`, `--glass-border-focus`
- テキスト・ステータス: `--text-main`, `--text-muted`, `--text-dim`, `--status-unused-*`, `--status-used-*`, `--status-duplicate-*`
- レイアウト: `--radius-sm/md/lg/full`, `--shadow-glow`, `--shadow-card`, `--bottom-bar-height: 72px`

---

## 3. データ永続化（`localStorage`）仕様

| キー | 内容 | 注意点 |
| :--- | :--- | :--- |
| `sorascan_serials_v1` | `SerialRecord[]` | `getAll()` 内で旧レコード（`campaignId` 欠落等）の自動マイグレーションを実施。破壊的変更禁止。 |
| `sorascan_campaigns_v1` | `CampaignRecord[]` | 初回は `DEFAULT_CAMPAIGNS` で初期化。`serialSuffix` は英大文字 2 文字に正規化。 |
| `sorascan_active_campaign_id` | 選択中作品 ID 文字列 | 未設定時は先頭作品へフォールバック。 |
| `sorascan_settings_v1` | 設定オブジェクト | `soundEnabled`, `vibrationEnabled`, `continuousScan`, `autoCopyOnScan`, `defaultType`, `defaultTitle`, `geminiApiKey`。`getSettings()` がデフォルト値とマージして返す。 |

詳細な TypeScript インターフェース定義は [docs/ARCHITECTURE.md](ARCHITECTURE.md#4-データモデルスキーマ設計) を参照してください。

---

## 4. 変更パターン別プレイブック（How-To）

### A. 新しいシングル・アルバムを標準プリセットに追加する
1. `js/storage.js` の `DEFAULT_CAMPAIGNS` に新作品オブジェクトを追加（`id`, `title`, `shortTitle`, `serialSuffix`, `applyUrl`, `period`, `createdAt`）。
2. `applyUrl` は forTUNE meets の登録画面直行ルート（`#/registration`）を含める（`Storage.getDirectRegistrationUrl()` でも補完される）。
3. `js/storage.js` の `getSettings()` 内 `defaultTitle` および `index.html` の静的デフォルトリンク（`#btnOpenLotterySite`, `#btnOpenRealSiteFromModal`）を確認・更新する。
4. 既存ユーザーの `localStorage` に既に `sorascan_campaigns_v1` がある場合、自動上書きされない仕様（ユーザーデータ保護）を意識して動作確認する。

### B. OCR パイプライン / Gemini プロンプト / サフィックス補正を改修する
1. 単一券 OCR は `ScannerEngine.captureAndRecognize()` → `preprocessImage()` → `parseCandidateSerials()`、複数一括 OCR は `recognizeMultipleSerialsWithGemini()` / `recognizeMultipleSerialsWithTesseract()` を確認する。
2. Gemini API 呼び出しは `responseMimeType: 'application/json'` の Structured Output を前提としている。プロンプト変更時も返却形式（JSON 文字列配列）と `isSuffixNearMatch()` によるクライアント側救済を崩さないこと。
3. API キー未設定時・ネットワークエラー時の Tesseract.js フォールバック経路が壊れていないか確認する。

### C. ブックマークレット / `mock-apply.html` を改修する
1. forTUNE meets の DOM 構造（初期 3 枠 `#inputSerial1`〜`#inputSerial3`、「＋ 入力枠を追加」で最大 10 枠、登録ボタン活性化条件）に変更があった場合：
   - `js/bookmarklet.js` の `generateTinyCode()` と `generateCode()` の**両方**を更新する。
   - `mock-apply.html` も同じ DOM 構造になるよう同期更新する。
2. `generateTinyCode()` を編集した後は、生成文字列の長さが **1KB（約 1,000 文字）未満**に収まっているか必ず計測する（Android Chrome のブックマーク登録文字数制限回避のため）。
3. 値注入には必ず `Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set` + `input` / `change` イベント発火を使う。

### D. 新しい JS / CSS / アセットファイルを追加する
1. `index.html` または `js/app.js` から相対パス `./` で参照する。
2. `sw.js` の `ASSETS_TO_CACHE` に新ファイルを追加し、必要に応じて `CACHE_NAME` のバージョンを上げる。

---

## 5. テスト・検証ワークフロー

Node.js 標準のゼロ依存テスト（`node --test`）とブラウザ検証を組み合わせて確認します。

0. **自動ユニットテスト実行**:
   ```bash
   node --test tests/*.test.js
   ```
   - `Storage` 正規化・URL サニタイズ・一括パース・旧データマイグレーション、`serial-parser` サフィックス補正、`gemini-client` モデル定数/レスポンス抽出、`BookmarkletEngine` 超軽量版 1,000 文字未満制約を自動検証します。

1. **ローカルサーバー起動**:
   ```bash
   npx -y serve . -l 5173
   ```
2. **UI・ストレージ・一括登録の確認**:
   - `http://localhost:5173/` を開き、コンソールエラーがないことを確認。
   - 「模擬券テスト」タブ（`viewSimulator`）で模擬チケット生成 → OCR スキャン → 確認モーダル → 保存 → 一覧表示・CSV/JSON 出力を確認。
   - 「シリアル一括登録」モーダルでテキスト貼り付け（正常・重複・桁/末尾不一致の混在ケース）を確認。
3. **ブックマークレット & シーケンサーの確認**:
   - 未応募シリアルを数件登録した状態で「自動登録アシスタント」モーダルを開く。
   - `http://localhost:5173/mock-apply.html` を開き、通常版・超軽量版それぞれのブックマークレット実行、枠自動拡張（4件〜10件）、登録ボタン活性化を確認。
4. **OCR ハーネス（任意）**:
   - ローカルに `sample-ticket.jpg`（`.gitignore` 対象）がある場合、`http://localhost:5173/test-harness.html` で QR + 作品自動抽出を確認。
5. **スマホ実機確認時の注意**:
   - `http://192.168.x.x:5173/` 等の非 HTTPS 環境では `getUserMedia` がブラウザによりブロックされる（Secure Context 制限）。`<input type="file" capture="environment">` 経路、または Android Chrome の `chrome://flags`（`Insecure origins treated as secure`）で検証する。

---

## 6. 既知の注意点・技術的負債メモ

AI エージェントが作業時に見落としやすい現状の注意点です：

- **`sw.js` のキャッシュリスト同期**: 新しい JS / CSS モジュールを追加した場合は、必ず `sw.js` の `ASSETS_TO_CACHE` に追加し、`CACHE_NAME` のバージョンを上げてください。
- **モジュラー構成（非ビルド）**: `js/app.js` は `js/ui/*.js` へ、`js/scanner.js` は `js/ocr/*.js` へ、`css/style.css` は `css/tokens.css` / `views.css` / `modals.css` へ分割されています。変更時は該当モジュールのみを局所的に編集してください。
- **`.gitignore` 対象ファイル**: `sample-ticket.jpg`, `debug-user-img.jpg`, `test-user-debug.html`, `compare-binarization.html`, `package.json`, `package-lock.json`, `*.htm`, `*_files/` はローカル専用で Git 管理外です。これらに依存するコードやリンクを本番機能へ混ぜないでください。
