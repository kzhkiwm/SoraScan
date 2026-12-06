# AGENTS.md — SoraScan AI 開発ガイド

このファイルは、AI コーディングエージェント（Antigravity / Claude Code / Cursor / Codex 等）が **SoraScan** リポジトリを理解し、安全かつ一貫性のある変更を行うためのエントリーポイントです。

詳細なモジュール構造・改修レシピ・デバッグ手順は [docs/AI_DEV_GUIDE.md](docs/AI_DEV_GUIDE.md) を参照してください。

---

## 1. プロジェクト概要と技術スタック

**SoraScan** は、日向坂46の CD 封入シリアルナンバー（14桁英大文字数字）を OCR / QR / Gemini Vision で抽出し、重複チェック・ステータス管理・応募サイト入力補助までを完結する **完全クライアントサイド型 PWA** です。

- **構成**: Vanilla HTML5 + CSS3 + Native ES Modules（`<script type="module" src="./js/app.js">`）
- **ビルドステップなし**: バンドラ（Vite / Webpack 等）やトランスパイラは使用しません。静的ファイルとしてそのまま配信されます。
- **ランタイム外部ライブラリ（CDN 経由でグローバル読み込み）**:
  - `Tesseract.js v7` (`window.Tesseract`) — 端末内 OCR
  - `jsQR 1.4.0` (`window.jsQR`) — リアルタイム QR 検知
  - `QRCode 1.5.1` (`window.QRCode`) — 模擬チケット用 QR 生成
  - ※ ローカルの `package.json` / `node_modules` は `.gitignore` 対象の検証用ツールであり、ブラウザ上のアプリ本体には使用しません。

---

## 2. 起動・動作確認コマンド

リポジトリルートで静的サーバーを起動して確認します（Native ES Modules のため `file://` 直開きは不可）。

```bash
# 推奨
npx -y serve . -l 5173

# 代替（Python）
python -m http.server 5173
```

- メインアプリ: `http://localhost:5173/`
- 模擬応募サイト（forTUNE meets 再現・ブックマークレット検証用）: `http://localhost:5173/mock-apply.html`
- OCR / QR 検証ハーネス: `http://localhost:5173/test-harness.html`（`.gitignore` 対象の `sample-ticket.jpg` が必要）

---

## 3. 主要ファイル早見表

| パス | 役割 |
| :--- | :--- |
| `index.html` | 全画面 UI（初期表示 `viewList`・`viewScanner`・`viewSimulator` + 6つのモーダル）と CDN 読み込み |
| `css/tokens.css`, `css/views.css`, `css/modals.css` | 空色・おひさまカラーのライトデザイン用モジュラー CSS（`css/style.css` は後方互換エントリー） |
| `js/app.js` | `SoraScanApp` シェル。タブ切替・PWA 登録・7 つの UI コントローラー統括 |
| `js/ui/*.js` | 画面・モーダル別コントローラー（`list-view`, `scanner-view`, `confirm-modal`, `campaigns-modal`, `batch-import-modal`, `auto-apply-modal`, `settings-guide-sim`） |
| `js/utils/dom.js` | 共通 DOM ユーティリティ（`escapeHtml`, `copyTextSafe`, `showToast`, `downloadTextFile`, `bindModalClosers`） |
| `js/scanner.js` + `js/ocr/*.js` | `ScannerEngine` ファサードと OCR サブモジュール（`serial-parser`, `image-processor`, `gemini-client`） |
| `js/storage.js` + `js/storage/serial-utils.js` | `Storage` / `DEFAULT_CAMPAIGNS`、`localStorage` CRUD、純粋正規化・URL サニタイズ・一括パーサー |
| `js/bookmarklet.js` | `BookmarkletEngine` クラス。応募サイト向け通常版 / Android 超軽量版ブックマークレット生成 |
| `js/simulator.js` | `TicketSimulator`。動作確認用の架空応募券を Canvas 描画 |
| `sw.js` | PWA Service Worker（Network-First キャッシュ制御） |
| `manifest.webmanifest` | PWA マニフェスト |
| `mock-apply.html` | forTUNE meets 登録画面（初期3枠〜最大10枠）を再現した安全な検証用ページ |
| `tests/*.test.js` | ゼロ依存ユニットテスト（`node --test tests/*.test.js` で実行） |

---

## 4. 絶対に守るべき設計制約（Guardrails）

1. **完全クライアントサイド & プライバシー保護**
   - カメラ画像やシリアル番号を自前サーバーへ送信しないこと。
   - 外部通信はユーザーが任意設定した BYOK の Google Gemini API（直接通信）および CDN アセット取得のみ。API キーは `localStorage`（`sorascan_settings_v1`）以外に保存しないこと。
   - 応募サイト直行 URL は必ず `Storage.sanitizeUrl()` を通し、`http://` / `https://` 以外（`javascript:` 等）を拒否すること。
2. **非ビルド・Native ES Modules 構成の維持**
   - すべての JS import は拡張子付きの相対パス（例: `import { Storage } from './storage.js';`）で記述すること。
   - npm パッケージのベア指定子（`import ... from 'tesseract.js'` 等）をアプリ本体コードに書かないこと。
3. **`localStorage` スキーマの後方互換性**
   - 永続化キーは以下の 4 つ。既存ユーザーのデータを壊さないよう、フィールド追加時はデフォルト値補完・マイグレーションを維持すること。
     - `sorascan_serials_v1`
     - `sorascan_settings_v1`
     - `sorascan_campaigns_v1`
     - `sorascan_active_campaign_id`
4. **ドメイン仕様（日向坂46 シリアル）**
   - シリアルは **ハイフンなし英大文字・数字 14 桁** に正規化（`Storage.normalizeSerial()`）して保持・重複判定すること。
   - 作品ごとの固定末尾 2 文字（`serialSuffix`、例: 18th は `TN`）を OCR 補正・一括バリデーションの事前知識として活用する設計を壊さないこと。
   - 一括登録フローでは意図的に盤種（Type-A 等）の入力を要求しない設計。不要な入力ステップを追加しないこと。
5. **Gemini API & オフラインフォールバック**
   - 現行モデルは `js/ocr/gemini-client.js` の `GEMINI_MODEL = 'gemini-3.5-flash-lite'`。提供終了済みの `gemini-2.0-flash` 等へ戻さないこと。
   - API キー未設定時・オフライン時は端末内 Tesseract.js へ自動フォールバックする経路を維持すること。
6. **ブックマークレットの制約**
   - 値注入は React 等の仮想 DOM に対応するため、`HTMLInputElement.prototype.value` のネイティブセッター + `input` / `change` イベント発火を必ず維持すること。
   - `BookmarkletEngine.generateTinyCode()` は Android Chrome のブックマーク URL 長制限対策として **超軽量（1KB 未満目安）** を維持すること。
   - 全自動連続登録の安全待機ディレイ（Rate-Limiting 対策）を削除・極端に短縮しないこと。
   - ブックマークレットの DOM セレクタを変更した場合は `mock-apply.html` との整合性も必ず確認すること。
7. **初期表示とカメラ権限**
   - 起動時の初期タブは `viewList`（シリアル一覧）。起動直後にカメラを自動起動しないこと。
8. **Git コミット禁止データ**
   - 実在のシリアルコード、実券面写真、`*.htm` / `*_files/`、個人のデバッグ用画像や API キーを絶対にコミットしないこと（`.gitignore` を確認）。

---

## 5. コーディング・デザイン・コミット規約

- **デザインシステム**: 日向坂46 空色（`--sky-blue: #7CC7E8` / `--sky-blue-deep: #0B6EBA`）、おひさま（`--sun-yellow: #FFCE54`）、明るくクリアな空色ライトデザイン（`--sky-blue-pale: #F0F8FF` 背景 + 純白カード `#FFFFFF`）、モバイルファースト。ハードコード色は避け `css/style.css` の `:root` トークンを使う。
- **XSS 対策**: ユーザー入力や OCR テキストを `innerHTML` に展開する際は必ず `this.escapeHtml()` を通すこと。
- **ファイル追加時の PWA 対応**: 新しい JS/CSS/アセットをアプリ本体に追加した場合は、`sw.js` の `ASSETS_TO_CACHE` 更新と `CACHE_NAME` のバンプ要否を確認すること。
- **コミットメッセージ**: 日本語 Conventional Commits を使用（例: `feat(ocr): ...`, `fix(bookmarklet): ...`, `docs: ...`）。

---

## 6. 関連ドキュメント

- [docs/AI_DEV_GUIDE.md](docs/AI_DEV_GUIDE.md) — モジュール詳細マップ、データ構造、変更パターン別レシピ、検証手順、既知の注意点
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — システム全体構成、OCR パイプライン、Auto-Apply アーキテクチャ設計書
- [docs/USER_MANUAL.md](docs/USER_MANUAL.md) — エンドユーザー向け操作マニュアル
- [README.md](README.md) — プロジェクト紹介・機能一覧・セットアップ手順
