/**
 * SoraScan - Batch Import Modal Controller
 * テキスト一括登録・リアルタイム解析・写真一括OCR・クイックGeminiキー設定
 */

import { Storage } from '../storage.js';
import { escapeHtml } from '../utils/dom.js';

export class BatchImportModalController {
  constructor(app) {
    this.app = app;
    this.currentBatchAnalysis = null;

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.modalBatchImport = document.getElementById('modalBatchImport');
    this.btnOpenBatchImportModal = document.getElementById('btnOpenBatchImportModal');
    this.btnEmptyGoBatchImport = document.getElementById('btnEmptyGoBatchImport');
    this.btnCloseBatchImportModal = document.getElementById('btnCloseBatchImportModal');
    this.btnCancelBatchImport = document.getElementById('btnCancelBatchImport');
    this.selectBatchImportCampaign = document.getElementById('selectBatchImportCampaign');
    this.badgeBatchImportSuffix = document.getElementById('badgeBatchImportSuffix');
    this.inputBatchImportNote = document.getElementById('inputBatchImportNote');
    this.btnBatchImportPasteClipboard = document.getElementById('btnBatchImportPasteClipboard');
    this.textareaBatchImportSerials = document.getElementById('textareaBatchImportSerials');
    this.batchImportSummary = document.getElementById('batchImportSummary');
    this.batchSummaryNotice = document.getElementById('batchSummaryNotice');
    this.badgeBatchValidCount = document.getElementById('badgeBatchValidCount');
    this.badgeBatchNewCount = document.getElementById('badgeBatchNewCount');
    this.badgeBatchDupCount = document.getElementById('badgeBatchDupCount');
    this.badgeBatchInvalidCount = document.getElementById('badgeBatchInvalidCount');
    this.batchPreviewWrapper = document.getElementById('batchPreviewWrapper');
    this.batchPreviewChips = document.getElementById('batchPreviewChips');
    this.btnExecuteBatchImport = document.getElementById('btnExecuteBatchImport');

    this.fileBatchImportCamera = document.getElementById('fileBatchImportCamera');
    this.btnBatchImportCamera = document.getElementById('btnBatchImportCamera');
    this.btnScannerGoBatchCamera = document.getElementById('btnScannerGoBatchCamera');
    this.fileBatchImportPhoto = document.getElementById('fileBatchImportPhoto');
    this.btnBatchImportPhoto = document.getElementById('btnBatchImportPhoto');
    this.batchOcrLoadingOverlay = document.getElementById('batchOcrLoadingOverlay');
    this.batchOcrLoadingTitle = document.getElementById('batchOcrLoadingTitle');
    this.batchOcrLoadingDesc = document.getElementById('batchOcrLoadingDesc');
    this.bannerBatchGeminiKey = document.getElementById('bannerBatchGeminiKey');
    this.btnDismissGeminiBanner = document.getElementById('btnDismissGeminiBanner');
    this.inputBatchQuickGeminiKey = document.getElementById('inputBatchQuickGeminiKey');
    this.btnSaveBatchQuickGeminiKey = document.getElementById('btnSaveBatchQuickGeminiKey');
  }

  bindEvents() {
    if (this.btnOpenBatchImportModal) {
      this.btnOpenBatchImportModal.addEventListener('click', () => this.openBatchImportModal());
    }
    if (this.btnEmptyGoBatchImport) {
      this.btnEmptyGoBatchImport.addEventListener('click', () => this.openBatchImportModal());
    }
    if (this.btnCloseBatchImportModal) {
      this.btnCloseBatchImportModal.addEventListener('click', () => this.closeBatchImportModal());
    }
    if (this.btnCancelBatchImport) {
      this.btnCancelBatchImport.addEventListener('click', () => this.closeBatchImportModal());
    }
    if (this.selectBatchImportCampaign) {
      this.selectBatchImportCampaign.addEventListener('change', () => {
        this.updateBatchImportSuffixBadge();
        this.updateBatchImportAnalysis();
      });
    }
    if (this.textareaBatchImportSerials) {
      this.textareaBatchImportSerials.addEventListener('input', () => this.updateBatchImportAnalysis());
    }
    if (this.btnBatchImportPasteClipboard) {
      this.btnBatchImportPasteClipboard.addEventListener('click', () => this.pasteClipboardToBatchImport());
    }

    if (this.btnBatchImportCamera && this.fileBatchImportCamera) {
      this.btnBatchImportCamera.addEventListener('click', () => this.fileBatchImportCamera.click());
      this.fileBatchImportCamera.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.executeBatchPhotoOCR(e.target.files[0]);
        }
      });
    }

    if (this.btnScannerGoBatchCamera && this.fileBatchImportCamera) {
      this.btnScannerGoBatchCamera.addEventListener('click', () => {
        this.openBatchImportModal();
        setTimeout(() => {
          this.fileBatchImportCamera.click();
        }, 150);
      });
    }

    if (this.btnBatchImportPhoto && this.fileBatchImportPhoto) {
      this.btnBatchImportPhoto.addEventListener('click', () => this.fileBatchImportPhoto.click());
      this.fileBatchImportPhoto.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.executeBatchPhotoOCR(e.target.files[0]);
        }
      });
    }

    if (this.btnDismissGeminiBanner && this.bannerBatchGeminiKey) {
      this.btnDismissGeminiBanner.addEventListener('click', () => {
        this.bannerBatchGeminiKey.style.display = 'none';
      });
    }
    if (this.btnSaveBatchQuickGeminiKey) {
      this.btnSaveBatchQuickGeminiKey.addEventListener('click', () => this.saveQuickGeminiKey());
    }
    if (this.btnExecuteBatchImport) {
      this.btnExecuteBatchImport.addEventListener('click', () => this.executeBatchImport());
    }
  }

  isLoading() {
    return Boolean(this.batchOcrLoadingOverlay && this.batchOcrLoadingOverlay.style.display === 'flex');
  }

  openBatchImportModal() {
    const campaigns = Storage.getCampaigns();
    const activeCampId = Storage.getActiveCampaignId();

    this.selectBatchImportCampaign.innerHTML = campaigns.map(c => `
      <option value="${c.id}" ${c.id === activeCampId ? 'selected' : ''}>
        ${escapeHtml(c.shortTitle || c.title)}
      </option>
    `).join('');

    this.inputBatchImportNote.value = '';
    this.textareaBatchImportSerials.value = '';
    this.updateBatchImportSuffixBadge();
    this.updateBatchImportAnalysis();

    const apiKey = Storage.getSettings().geminiApiKey;
    if (this.bannerBatchGeminiKey) {
      this.bannerBatchGeminiKey.style.display = (!apiKey || !apiKey.trim()) ? 'block' : 'none';
    }

    this.modalBatchImport.classList.add('open');
    setTimeout(() => {
      this.textareaBatchImportSerials.focus();
    }, 100);
  }

  closeBatchImportModal() {
    this.modalBatchImport.classList.remove('open');
    this.currentBatchAnalysis = null;
  }

  updateBatchImportSuffixBadge() {
    const campId = this.selectBatchImportCampaign.value;
    const suffix = Storage.getCampaignSuffix(campId);
    if (suffix) {
      this.badgeBatchImportSuffix.textContent = `末尾: ${suffix} 必須`;
      this.badgeBatchImportSuffix.style.display = 'inline-flex';
    } else {
      this.badgeBatchImportSuffix.style.display = 'none';
    }
  }

  updateBatchImportAnalysis() {
    const rawText = this.textareaBatchImportSerials.value;
    const campId = this.selectBatchImportCampaign.value;
    const suffix = Storage.getCampaignSuffix(campId);

    const result = Storage.parseBatchSerials(rawText, campId);
    this.currentBatchAnalysis = result;

    this.badgeBatchValidCount.textContent = result.validCount;
    this.badgeBatchNewCount.textContent = result.newSerials.length;
    this.badgeBatchDupCount.textContent = result.existingSerials.length;
    this.badgeBatchInvalidCount.textContent = result.invalidCount;

    if (!rawText.trim()) {
      this.batchSummaryNotice.textContent = 'テキストを入力してください';
      this.btnExecuteBatchImport.disabled = true;
      this.btnExecuteBatchImport.textContent = '一括登録を実行 (0件)';
      this.batchPreviewWrapper.style.display = 'none';
      this.batchPreviewChips.innerHTML = '';
      return;
    }

    let notice = suffix
      ? `対象作品の末尾「${suffix}」と合致する14桁コードを抽出中`
      : '14桁英数字コードを抽出中';
    if (result.duplicateInInputCount > 0) {
      notice += ` (入力内重複 ${result.duplicateInInputCount}件を統合)`;
    }
    this.batchSummaryNotice.textContent = notice;

    const newCount = result.newSerials.length;
    if (newCount > 0) {
      this.btnExecuteBatchImport.disabled = false;
      this.btnExecuteBatchImport.textContent = `一括登録を実行 (${newCount}件)`;
    } else {
      this.btnExecuteBatchImport.disabled = true;
      this.btnExecuteBatchImport.textContent = result.existingSerials.length > 0
        ? 'すべて登録済みです (0件)'
        : '一括登録を実行 (0件)';
    }

    const previewList = [
      ...result.newSerials.map(s => ({ code: s.serial, kind: 'new' })),
      ...result.existingSerials.map(s => ({ code: s.serial, kind: 'dup' }))
    ];
    const invalidList = (result.invalidSamples || []).map(item => ({
      code: item.clean || item.token,
      kind: 'invalid',
      reason: item.reason === 'suffix_mismatch' ? '末尾不一致' : '桁/文字不正'
    }));

    if (previewList.length > 0 || invalidList.length > 0) {
      this.batchPreviewWrapper.style.display = 'block';
      const maxDisplay = 20;
      const displayItems = previewList.slice(0, maxDisplay);
      const validHtml = displayItems.map(item => `
        <span class="batch-chip ${item.kind === 'new' ? 'chip-new' : 'chip-dup'}" title="${item.kind === 'new' ? '新規登録' : '既存登録済み(スキップ)'}">
          ${escapeHtml(Storage.formatSerialForDisplay(item.code))}
          <span style="font-size:0.65rem; opacity:0.8;">(${item.kind === 'new' ? '新規' : '登録済'})</span>
        </span>
      `).join('') + (previewList.length > maxDisplay ? `<span style="font-size:0.75rem; color:var(--text-muted); align-self:center;">...他 ${previewList.length - maxDisplay} 件</span>` : '');

      const invalidHtml = invalidList.map(item => `
        <span class="batch-chip chip-invalid" title="除外: ${item.reason}">
          ${escapeHtml(item.code)}
          <span style="font-size:0.65rem; opacity:0.85;">(${item.reason})</span>
        </span>
      `).join('') + (result.invalidCount > invalidList.length ? `<span style="font-size:0.72rem; color:#B91C1C; align-self:center;">...他除外 ${result.invalidCount - invalidList.length} 件</span>` : '');

      this.batchPreviewChips.innerHTML = validHtml + invalidHtml;
    } else {
      this.batchPreviewWrapper.style.display = 'none';
      this.batchPreviewChips.innerHTML = '';
    }
  }

  async pasteClipboardToBatchImport() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        throw new Error('クリップボードAPI非対応');
      }
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        this.app.showToast('⚠️ クリップボードが空です');
        return;
      }
      this.textareaBatchImportSerials.value = text;
      this.updateBatchImportAnalysis();
      this.app.showToast('📋 クリップボードからテキストを貼り付けました');
    } catch (e) {
      console.warn('Clipboard read failed:', e);
      this.app.showToast('⚠️ クリップボードの自動読取が制限されています。直接貼り付けてください');
      this.textareaBatchImportSerials.focus();
    }
  }

  executeBatchImport() {
    if (!this.currentBatchAnalysis || this.currentBatchAnalysis.newSerials.length === 0) {
      this.app.showToast('⚠️ 新規登録可能なシリアルがありません');
      return;
    }

    const campId = this.selectBatchImportCampaign.value;
    const note = this.inputBatchImportNote.value.trim();
    const newItems = this.currentBatchAnalysis.newSerials.map(s => ({
      serial: s.serial,
      note
    }));

    const result = Storage.batchAdd(newItems, campId, note);

    if (result.addedCount > 0) {
      this.app.showToast(`🎉 ${result.addedCount} 件のシリアルを一括登録しました！`);
      this.closeBatchImportModal();
      this.app.renderList();
    } else {
      this.app.showToast('⚠️ 登録できるシリアルがありませんでした');
    }
  }

  saveQuickGeminiKey() {
    const val = this.inputBatchQuickGeminiKey ? this.inputBatchQuickGeminiKey.value.trim() : '';
    if (!val) {
      this.app.showToast('⚠️ APIキーを入力してください');
      return;
    }
    Storage.saveSettings({ geminiApiKey: val });
    if (this.app.settingsGuideSim && this.app.settingsGuideSim.inputGeminiApiKey) {
      this.app.settingsGuideSim.inputGeminiApiKey.value = val;
    }
    if (this.bannerBatchGeminiKey) {
      this.bannerBatchGeminiKey.style.display = 'none';
    }
    this.app.updateScannerGeminiHint();
    this.app.showToast('✨ Gemini APIキーを保存しました！高精度一括解析が有効です');
  }

  async executeBatchPhotoOCR(file) {
    if (!file) return;
    if (this.fileBatchImportPhoto) this.fileBatchImportPhoto.value = '';
    if (this.fileBatchImportCamera) this.fileBatchImportCamera.value = '';

    const campId = this.selectBatchImportCampaign.value;
    const suffix = Storage.getCampaignSuffix(campId);
    const apiKey = Storage.getSettings().geminiApiKey;

    if (this.batchOcrLoadingOverlay) {
      if (apiKey) {
        this.batchOcrLoadingTitle.textContent = 'Gemini AIで複数シリアルを一括解析中...';
        this.batchOcrLoadingDesc.textContent = suffix
          ? `末尾「${suffix}」を条件に画像内のすべての券面を検出しています`
          : '画像内のすべての応募券を検出しています（数秒かかります）';
      } else {
        this.batchOcrLoadingTitle.textContent = '端末内OCRで解析中...';
        this.batchOcrLoadingDesc.textContent = '文字を認識中... (高精度な一括検出にはGeminiキー推奨)';
      }
      this.batchOcrLoadingOverlay.style.display = 'flex';
    }

    try {
      const result = apiKey
        ? await this.app.scanner.recognizeMultipleSerialsWithGemini(file, apiKey, suffix)
        : await this.app.scanner.recognizeMultipleSerialsWithTesseract(file, suffix);

      const serials = (result && result.serials) ? result.serials : [];

      if (serials.length > 0) {
        const currentText = this.textareaBatchImportSerials.value.trim();
        const joinedCodes = serials.join('\n');
        this.textareaBatchImportSerials.value = currentText ? `${currentText}\n${joinedCodes}` : joinedCodes;

        this.updateBatchImportAnalysis();
        this.app.showToast(`🎉 画像から ${serials.length} 件のシリアルナンバーを検出しました！`);
      } else {
        this.app.showToast('⚠️ 有効なシリアルコードを検出できませんでした。より正面から明るい場所で撮影してください');
        if (!apiKey && this.bannerBatchGeminiKey) {
          this.bannerBatchGeminiKey.style.display = 'block';
        }
      }
    } catch (err) {
      console.error('Batch Photo OCR failed:', err);
      this.app.showToast(`⚠️ 一括OCR解析に失敗しました: ${err.message || '通信エラー'}`);
    } finally {
      if (this.batchOcrLoadingOverlay) {
        this.batchOcrLoadingOverlay.style.display = 'none';
      }
    }
  }
}
