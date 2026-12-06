/**
 * SoraScan - Scanner View Controller
 * カメラ/写真スキャン・QR検知・複数枚一括スキャンファースト & 検出ストックトレイ
 */

import { Storage } from '../storage.js';
import { escapeHtml } from '../utils/dom.js';

export class ScannerViewController {
  constructor(app) {
    this.app = app;
    this.isProcessing = false;
    this.lastScannedSerial = null;
    this.lastScanTimestamp = 0;
    this.scannerMode = 'batch';
    this.scannerBatchStock = [];

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.videoElement = document.getElementById('cameraVideo');
    this.cropTargetBox = document.getElementById('cropTargetBox');
    this.statusDot = document.getElementById('statusDot');
    this.statusMessage = document.getElementById('statusMessage');
    this.btnCaptureOCR = document.getElementById('btnCaptureOCR');
    this.fileImageUpload = document.getElementById('fileImageUpload');
    this.btnManualInput = document.getElementById('btnManualInput');
    this.checkContinuous = document.getElementById('checkContinuous');
    this.btnSwitchCamera = document.getElementById('btnSwitchCamera');
    this.btnToggleTorch = document.getElementById('btnToggleTorch');

    // 複数枚一括スキャン・ファースト UI
    this.viewfinderWrapper = document.getElementById('viewfinderWrapper');
    this.btnScanModeBatch = document.getElementById('btnScanModeBatch');
    this.btnScanModeSingle = document.getElementById('btnScanModeSingle');
    this.batchGridOverlay = document.getElementById('batchGridOverlay');
    this.singleTargetOverlay = document.getElementById('singleTargetOverlay');
    this.scannerBatchLoading = document.getElementById('scannerBatchLoading');
    this.scannerBatchLoadingTitle = document.getElementById('scannerBatchLoadingTitle');
    this.scannerBatchLoadingDesc = document.getElementById('scannerBatchLoadingDesc');
    this.batchScannerControls = document.getElementById('batchScannerControls');
    this.singleScannerControls = document.getElementById('singleScannerControls');
    this.scannerBatchGeminiHint = document.getElementById('scannerBatchGeminiHint');
    this.btnScannerHintOpenSettings = document.getElementById('btnScannerHintOpenSettings');
    this.fileBatchScanCameraFallback = document.getElementById('fileBatchScanCameraFallback');
    this.fileBatchScanPhotos = document.getElementById('fileBatchScanPhotos');
    this.btnBatchCaptureCamera = document.getElementById('btnBatchCaptureCamera');
    this.btnBatchPickPhotos = document.getElementById('btnBatchPickPhotos');
    this.btnBatchGoTextImport = document.getElementById('btnBatchGoTextImport');
    this.scannerBatchTray = document.getElementById('scannerBatchTray');
    this.trayCountBadge = document.getElementById('trayCountBadge');
    this.trayDupBadge = document.getElementById('trayDupBadge');
    this.btnClearScannerBatch = document.getElementById('btnClearScannerBatch');
    this.scannerBatchTrayChips = document.getElementById('scannerBatchTrayChips');
    this.inputScannerBatchNote = document.getElementById('inputScannerBatchNote');
    this.btnCommitScannerBatch = document.getElementById('btnCommitScannerBatch');
  }

  bindEvents() {
    if (this.checkContinuous) {
      this.checkContinuous.addEventListener('change', (e) => {
        Storage.saveSettings({ continuousScan: e.target.checked });
        this.app.showToast(e.target.checked ? '⚡ 連続スキャンモードをONにしました' : '通常確認モードに切り替えました');
      });
    }

    if (this.btnSwitchCamera) {
      this.btnSwitchCamera.addEventListener('click', () => {
        this.app.scanner.startCamera();
        this.app.showToast('カメラを再初期化しました');
      });
    }

    if (this.btnToggleTorch) {
      this.btnToggleTorch.addEventListener('click', async () => {
        const state = await this.app.scanner.toggleTorch();
        this.btnToggleTorch.classList.toggle('active', state);
        this.app.showToast(state ? '💡 ライトを点灯しました' : 'ライトを消灯しました');
      });
    }

    if (this.btnCaptureOCR) {
      this.btnCaptureOCR.addEventListener('click', () => this.executeOCRFromCamera());
    }

    if (this.fileImageUpload) {
      this.fileImageUpload.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.executeOCRFromFile(e.target.files[0]);
          e.target.value = '';
        }
      });
    }

    if (this.btnManualInput) {
      this.btnManualInput.addEventListener('click', () => {
        this.app.openConfirmModal({
          serial: '',
          rawText: '',
          scanMethod: 'manual'
        });
      });
    }

    // 複数枚一括スキャン・ファースト UI
    if (this.btnScanModeBatch) {
      this.btnScanModeBatch.addEventListener('click', () => this.setScannerMode('batch'));
    }
    if (this.btnScanModeSingle) {
      this.btnScanModeSingle.addEventListener('click', () => this.setScannerMode('single'));
    }
    if (this.btnBatchCaptureCamera) {
      this.btnBatchCaptureCamera.addEventListener('click', () => this.captureBatchFromCamera());
    }
    if (this.btnBatchPickPhotos && this.fileBatchScanPhotos) {
      this.btnBatchPickPhotos.addEventListener('click', () => this.fileBatchScanPhotos.click());
    }
    if (this.fileBatchScanPhotos) {
      this.fileBatchScanPhotos.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) {
          this.handleBatchScanFiles(e.target.files);
          e.target.value = '';
        }
      });
    }
    if (this.fileBatchScanCameraFallback) {
      this.fileBatchScanCameraFallback.addEventListener('change', (e) => {
        if (e.target.files && e.target.files.length > 0) {
          this.handleBatchScanFiles(e.target.files);
          e.target.value = '';
        }
      });
    }
    if (this.btnBatchGoTextImport) {
      this.btnBatchGoTextImport.addEventListener('click', () => this.app.openBatchImportModal());
    }
    if (this.btnScannerHintOpenSettings) {
      this.btnScannerHintOpenSettings.addEventListener('click', () => this.app.openSettingsModal());
    }
    if (this.btnCommitScannerBatch) {
      this.btnCommitScannerBatch.addEventListener('click', () => this.commitScannerBatchStock());
    }
    if (this.btnClearScannerBatch) {
      this.btnClearScannerBatch.addEventListener('click', () => {
        this.scannerBatchStock = [];
        this.renderScannerBatchTray();
        this.app.showToast('検出ストックをクリアしました');
      });
    }
  }

  updateScannerStatus(info) {
    if (!this.statusMessage || !this.statusDot) return;
    this.statusMessage.textContent = info.message;

    const httpsBanner = document.getElementById('httpsWarningBanner');
    if (httpsBanner) {
      httpsBanner.style.display = info.isHttpsIssue ? 'block' : 'none';
    }

    if (info.status === 'processing' || info.status === 'ocr_loading') {
      this.statusDot.style.background = '#FFCE54';
      this.statusDot.classList.add('pulsing');
    } else if (info.status === 'ready' || info.status === 'done') {
      this.statusDot.style.background = '#7CC7E8';
      this.statusDot.classList.remove('pulsing');
    } else if (info.status === 'error') {
      this.statusDot.style.background = '#EF4444';
      this.statusDot.classList.remove('pulsing');
    }
  }

  handleQRResult(result) {
    const now = Date.now();
    const identifier = result.serial || result.url || result.raw;
    if (this.lastScannedSerial === identifier && (now - this.lastScanTimestamp) < 1500) {
      return;
    }
    this.lastScannedSerial = identifier;
    this.lastScanTimestamp = now;

    if (!result.serial && result.url) {
      const campaigns = Storage.getCampaigns();
      const matched = campaigns.find(c => c.applyUrl && (c.applyUrl === result.url || result.url.startsWith(c.applyUrl)));
      if (matched) {
        if (Storage.getActiveCampaignId() !== matched.id) {
          Storage.setActiveCampaignId(matched.id);
          this.app.renderCampaignSelectors();
          this.app.renderList();
          this.app.showToast(`🎯 QRコードから検知: 対象作品を「${matched.shortTitle || matched.title}」に切り替えました`);
        }
      } else {
        console.log('QR detected URL:', result.url);
      }
      return;
    }

    const duplicate = Storage.checkDuplicate(result.serial);

    if (this.checkContinuous && this.checkContinuous.checked) {
      if (duplicate) {
        this.app.showToast(`⚠️ 重複: ${Storage.formatSerialForDisplay(result.serial)} は登録済みです`);
      } else {
        const activeCamp = Storage.getActiveCampaign();
        Storage.add({
          serial: result.serial,
          rawText: result.raw,
          type: '',
          campaignId: activeCamp.id,
          scanMethod: 'qr'
        });
        this.app.showToast(`⚡ [QR読取] ${Storage.formatSerialForDisplay(result.serial)} を自動登録しました`);
        this.app.renderList();
      }
    } else {
      this.app.openConfirmModal({
        serial: result.serial,
        rawText: result.raw,
        scanMethod: 'qr'
      });
    }
  }

  async executeOCRFromCamera() {
    if (this.isProcessing) return;
    this.isProcessing = true;
    this.btnCaptureOCR.disabled = true;
    this.btnCaptureOCR.innerHTML = `
      <svg class="status-dot pulsing" style="width:18px;height:18px;display:inline-block;" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#FFF"/></svg>
      OCR文字解析中...
    `;

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const expectedSuffix = Storage.getCampaignSuffix();
      const res = await this.app.scanner.captureAndRecognize(this.videoElement, {
        cropToGuide: true,
        geminiApiKey: apiKey,
        expectedSuffix
      });

      if (!res.bestSerial) {
        this.app.showToast('シリアル番号を検出できませんでした。枠内に近づけて撮影してください。');
      } else {
        this.handleOCRResult(res);
      }
    } catch (e) {
      console.error('OCR Error:', e);
      this.app.showToast('OCR解析中にエラーが発生しました');
    } finally {
      this.isProcessing = false;
      this.btnCaptureOCR.disabled = false;
      this.btnCaptureOCR.innerHTML = `
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <circle cx="12" cy="12" r="3"></circle>
          <path d="M19 4h-3.17L14.4 2H9.6L8.17 4H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2z"/>
        </svg>
        シリアルを撮影・読み取る (OCR)
      `;
    }
  }

  async executeOCRFromFile(file) {
    if (this.isProcessing) return;
    this.isProcessing = true;
    this.app.showToast('アップロード画像を解析中...');

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const expectedSuffix = Storage.getCampaignSuffix();
      const res = await this.app.scanner.captureAndRecognize(file, {
        cropToGuide: false,
        geminiApiKey: apiKey,
        expectedSuffix
      });

      if (!res.bestSerial) {
        this.app.showToast('シリアル番号を検出できませんでした。');
      } else {
        this.handleOCRResult(res);
      }
    } catch (e) {
      console.error(e);
      this.app.showToast('画像ファイルの読み取りに失敗しました');
    } finally {
      this.isProcessing = false;
    }
  }

  handleOCRResult(res) {
    const serial = res.bestSerial;
    const duplicate = Storage.checkDuplicate(serial);

    if (this.checkContinuous && this.checkContinuous.checked) {
      if (duplicate) {
        this.app.showToast(`⚠️ 重複: ${Storage.formatSerialForDisplay(serial)} は既に登録済みです`);
      } else {
        const activeCamp = Storage.getActiveCampaign();
        Storage.add({
          serial,
          rawText: res.rawText,
          type: '',
          campaignId: activeCamp.id,
          campaignTitle: activeCamp.title,
          singleTitle: activeCamp.title,
          applyUrl: activeCamp.applyUrl,
          scanMethod: 'ocr'
        });
        this.app.showToast(`⚡ [OCR読取] ${Storage.formatSerialForDisplay(serial)} を自動登録しました`);
        this.app.renderList();
      }
    } else {
      this.app.openConfirmModal({
        serial,
        rawText: res.rawText,
        scanMethod: 'ocr'
      });
    }
  }

  setScannerMode(mode) {
    this.scannerMode = mode === 'single' ? 'single' : 'batch';
    const isBatch = this.scannerMode === 'batch';

    if (this.btnScanModeBatch) {
      this.btnScanModeBatch.classList.toggle('active', isBatch);
      this.btnScanModeBatch.setAttribute('aria-selected', String(isBatch));
    }
    if (this.btnScanModeSingle) {
      this.btnScanModeSingle.classList.toggle('active', !isBatch);
      this.btnScanModeSingle.setAttribute('aria-selected', String(!isBatch));
    }
    if (this.viewfinderWrapper) {
      this.viewfinderWrapper.classList.toggle('mode-batch', isBatch);
      this.viewfinderWrapper.classList.toggle('mode-single', !isBatch);
    }
    if (this.batchGridOverlay) {
      this.batchGridOverlay.style.display = isBatch ? 'flex' : 'none';
    }
    if (this.singleTargetOverlay) {
      this.singleTargetOverlay.style.display = isBatch ? 'none' : 'flex';
    }
    if (this.batchScannerControls) {
      this.batchScannerControls.style.display = isBatch ? 'flex' : 'none';
    }
    if (this.singleScannerControls) {
      this.singleScannerControls.style.display = isBatch ? 'none' : 'flex';
    }
    if (this.statusMessage && !this.isProcessing) {
      this.statusMessage.textContent = isBatch
        ? 'カメラ準備完了（複数枚を並べて一括撮影できます）'
        : 'カメラ準備完了（QRコードは自動検知）';
    }
  }

  updateScannerGeminiHint() {
    if (!this.scannerBatchGeminiHint) return;
    const apiKey = (Storage.getSettings().geminiApiKey || '').trim();
    this.scannerBatchGeminiHint.style.display = apiKey ? 'none' : 'flex';
  }

  async captureBatchFromCamera() {
    if (this.isProcessing) return;

    const hasLiveVideo = this.videoElement
      && this.videoElement.readyState >= 2
      && this.videoElement.videoWidth > 0;

    if (!hasLiveVideo) {
      if (this.fileBatchScanCameraFallback) {
        this.fileBatchScanCameraFallback.click();
      }
      return;
    }

    await this.runBatchScanSource(this.videoElement, 1, 1);
  }

  async handleBatchScanFiles(fileList) {
    if (this.isProcessing || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    let totalFound = 0;

    for (let i = 0; i < files.length; i++) {
      const count = await this.runBatchScanSource(files[i], i + 1, files.length, true);
      totalFound += count;
    }

    if (files.length > 1) {
      this.app.showToast(
        totalFound > 0
          ? `🎉 ${files.length}枚の写真から合計 ${totalFound} 件を検出ストックへ追加しました`
          : `⚠️ ${files.length}枚の写真から有効なシリアルを検出できませんでした`
      );
    }
  }

  async runBatchScanSource(source, index = 1, total = 1, suppressSummaryToast = false) {
    this.isProcessing = true;
    const activeCamp = Storage.getActiveCampaign();
    const expectedSuffix = Storage.getCampaignSuffix(activeCamp?.id);
    const apiKey = (Storage.getSettings().geminiApiKey || '').trim();
    const progressLabel = total > 1 ? ` (${index}/${total}枚目)` : '';

    if (this.scannerBatchLoading) {
      this.scannerBatchLoadingTitle.textContent = apiKey
        ? `Gemini AIで一括解析中...${progressLabel}`
        : `端末内OCRで一括解析中...${progressLabel}`;
      this.scannerBatchLoadingDesc.textContent = expectedSuffix
        ? `末尾「${expectedSuffix}」を条件にすべての券面を検出しています`
        : '画像内のすべての応募券を検出しています';
      this.scannerBatchLoading.style.display = 'flex';
    }

    try {
      let res;
      if (apiKey) {
        try {
          res = await this.app.scanner.recognizeMultipleSerialsWithGemini(source, apiKey, expectedSuffix);
        } catch (geminiErr) {
          console.warn('Gemini batch scan failed, falling back to Tesseract:', geminiErr);
          if (this.scannerBatchLoadingTitle) {
            this.scannerBatchLoadingTitle.textContent = `端末内OCRへ切替中...${progressLabel}`;
          }
          res = await this.app.scanner.recognizeMultipleSerialsWithTesseract(source, expectedSuffix);
        }
      } else {
        res = await this.app.scanner.recognizeMultipleSerialsWithTesseract(source, expectedSuffix);
      }

      const detected = (res && Array.isArray(res.serials)) ? res.serials : [];
      const addedToStock = this.addCodesToBatchStock(detected);

      if (!suppressSummaryToast) {
        if (detected.length > 0) {
          this.app.showToast(`🎉 ${detected.length}件検出しました（ストックに追加: ${addedToStock}件）`);
        } else {
          this.app.showToast('⚠️ シリアルを検出できませんでした。明るい場所で正面から撮影してください');
        }
      }
      return detected.length;
    } catch (err) {
      console.error('Batch scan error:', err);
      this.app.showToast(`⚠️ 一括解析エラー: ${err.message || '読み取りに失敗しました'}`);
      return 0;
    } finally {
      this.isProcessing = false;
      if (this.scannerBatchLoading) {
        this.scannerBatchLoading.style.display = 'none';
      }
    }
  }

  addCodesToBatchStock(codes) {
    if (!Array.isArray(codes) || codes.length === 0) return 0;
    const existingInStock = new Set(this.scannerBatchStock);
    let added = 0;

    codes.forEach(raw => {
      const clean = Storage.normalizeSerial(raw);
      if (clean.length === 14 && /^[A-Z0-9]{14}$/.test(clean) && !existingInStock.has(clean)) {
        this.scannerBatchStock.push(clean);
        existingInStock.add(clean);
        added++;
      }
    });

    this.renderScannerBatchTray();
    return added;
  }

  renderScannerBatchTray() {
    if (!this.scannerBatchTray || !this.scannerBatchTrayChips) return;

    if (this.scannerBatchStock.length === 0) {
      this.scannerBatchTray.style.display = 'none';
      this.scannerBatchTrayChips.innerHTML = '';
      return;
    }

    const existingSet = new Set(Storage.getAll().map(item => Storage.normalizeSerial(item.serial)));
    const newCodes = this.scannerBatchStock.filter(code => !existingSet.has(code));
    const dupCodes = this.scannerBatchStock.filter(code => existingSet.has(code));

    this.scannerBatchTray.style.display = 'flex';
    if (this.trayCountBadge) {
      this.trayCountBadge.textContent = `新規 ${newCodes.length} 件`;
    }
    if (this.trayDupBadge) {
      this.trayDupBadge.style.display = dupCodes.length > 0 ? 'inline-flex' : 'none';
      this.trayDupBadge.textContent = `登録済 ${dupCodes.length} 件`;
    }
    if (this.btnCommitScannerBatch) {
      this.btnCommitScannerBatch.disabled = newCodes.length === 0;
      this.btnCommitScannerBatch.textContent = newCodes.length > 0
        ? `✨ ストックした ${newCodes.length} 件を一括登録`
        : '新規登録対象がありません (0件)';
    }

    this.scannerBatchTrayChips.innerHTML = this.scannerBatchStock.map(code => {
      const isDup = existingSet.has(code);
      return `
        <span class="tray-chip ${isDup ? 'is-dup' : ''}" title="${isDup ? '既存登録済み（登録時スキップ）' : '新規登録対象'}">
          <span>${escapeHtml(code)}</span>
          <button type="button" class="tray-chip-remove" data-code="${escapeHtml(code)}" aria-label="${escapeHtml(code)} を除外">✕</button>
        </span>
      `;
    }).join('');

    this.scannerBatchTrayChips.querySelectorAll('.tray-chip-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetCode = btn.dataset.code;
        this.scannerBatchStock = this.scannerBatchStock.filter(c => c !== targetCode);
        this.renderScannerBatchTray();
      });
    });
  }

  commitScannerBatchStock() {
    if (this.scannerBatchStock.length === 0) return;
    const activeCampId = Storage.getActiveCampaignId();
    const note = this.inputScannerBatchNote ? this.inputScannerBatchNote.value.trim() : '';

    const res = Storage.batchAdd(this.scannerBatchStock, activeCampId, note);
    if (res.addedCount > 0) {
      this.scannerBatchStock = [];
      if (this.inputScannerBatchNote) this.inputScannerBatchNote.value = '';
      this.renderScannerBatchTray();
      this.app.renderList();
      this.app.showToast(`🎉 ${res.addedCount} 件のシリアルを一括登録しました！`);
      this.app.switchTab('viewList');
    } else {
      this.app.showToast('⚠️ すべて登録済みのため新規追加はありませんでした');
    }
  }
}
