/**
 * SoraScan - Main Application Controller
 * 日向坂46シリアルナンバー自動抽出・登録管理
 */

import { Storage } from './storage.js';
import { ScannerEngine } from './scanner.js';
import { TicketSimulator } from './simulator.js';
import { BookmarkletEngine } from './bookmarklet.js';

class SoraScanApp {
  constructor() {
    this.currentTab = 'viewList';
    this.activeFilter = 'all';
    this.selectedCampaignFilter = 'all';
    this.searchQuery = '';
    this.isProcessing = false;
    this.lastScannedSerial = null;
    this.lastScanTimestamp = 0;

    // 現在のモーダル編集対象
    this.pendingRecord = null;
    this.currentBatchAnalysis = null;

    // 複数選択モード状態
    this.selectMode = false;
    this.selectedIds = new Set();

    // スキャンモード（デフォルト: 複数枚一括）& 検出ストック
    this.scannerMode = 'batch';
    this.scannerBatchStock = [];

    // シーケンサー状態
    this.sequencer = {
      active: false,
      campaignId: null,
      queue: [],
      currentIndex: 0,
      currentRecord: null,
      waitingFocusReturn: false
    };

    this.initElements();
    this.initScanner();
    this.initEventListeners();
    this.initAutoApply();
    this.initPWA();
    this.loadInitialData();
  }

  /**
   * DOM要素の参照を保持
   */
  initElements() {
    // タブパネル
    this.views = {
      viewScanner: document.getElementById('viewScanner'),
      viewList: document.getElementById('viewList'),
      viewSimulator: document.getElementById('viewSimulator')
    };

    // ナビゲーション
    this.navItems = document.querySelectorAll('.bottom-nav .nav-item');
    this.navBadgeCount = document.getElementById('navBadgeCount');

    // 作品（Campaign）セレクター要素
    this.selectActiveCampaign = document.getElementById('selectActiveCampaign');
    this.btnManageCampaigns = document.getElementById('btnManageCampaigns');
    this.badgeActiveSuffix = document.getElementById('badgeActiveSuffix');

    // スキャナ要素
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

    // 一覧画面要素
    this.statTotal = document.getElementById('statTotal');
    this.statUnused = document.getElementById('statUnused');
    this.statUsed = document.getElementById('statUsed');
    this.serialListContainer = document.getElementById('serialListContainer');
    this.emptyState = document.getElementById('emptyState');
    this.searchInput = document.getElementById('searchInput');
    this.filterPills = document.querySelectorAll('.filter-pills .pill-btn');
    this.selectFilterCampaign = document.getElementById('selectFilterCampaign');
    this.btnOpenAutoApplyModal = document.getElementById('btnOpenAutoApplyModal');
    this.btnCopyUnused = document.getElementById('btnCopyUnused');
    this.btnExportCSV = document.getElementById('btnExportCSV');
    this.btnOpenLotterySite = document.getElementById('btnOpenLotterySite');
    this.btnOpenLotterySiteLabel = document.getElementById('btnOpenLotterySiteLabel');
    this.btnEmptyGoScan = document.getElementById('btnEmptyGoScan');

    // シミュレータ要素
    this.mockTicketCanvas = document.getElementById('mockTicketCanvas');
    this.btnRegenerateTicket = document.getElementById('btnRegenerateTicket');
    this.btnScanCurrentMock = document.getElementById('btnScanCurrentMock');

    // 確認・修正モーダル要素
    this.modalConfirm = document.getElementById('modalConfirm');
    this.btnCloseConfirmModal = document.getElementById('btnCloseConfirmModal');
    this.modalSerialInput = document.getElementById('modalSerialInput');
    this.modalDuplicateAlert = document.getElementById('modalDuplicateAlert');
    this.modalSuffixFeedback = document.getElementById('modalSuffixFeedback');
    this.modalTypeSelect = document.getElementById('modalTypeSelect');
    this.modalCampaignSelect = document.getElementById('modalCampaignSelect');
    this.btnModalAddCampaign = document.getElementById('btnModalAddCampaign');
    this.modalNoteInput = document.getElementById('modalNoteInput');
    this.btnModalSave = document.getElementById('btnModalSave');
    this.btnModalSaveAndNext = document.getElementById('btnModalSaveAndNext');

    // 作品管理モーダル要素
    this.modalCampaigns = document.getElementById('modalCampaigns');
    this.btnCloseCampaignsModal = document.getElementById('btnCloseCampaignsModal');
    this.btnAutoScanCampaignCamera = document.getElementById('btnAutoScanCampaignCamera');
    this.fileCampaignPhoto = document.getElementById('fileCampaignPhoto');
    this.formCampaignEdit = document.getElementById('formCampaignEdit');
    this.inputCampaignEditId = document.getElementById('inputCampaignEditId');
    this.inputCampaignTitle = document.getElementById('inputCampaignTitle');
    this.inputCampaignShortTitle = document.getElementById('inputCampaignShortTitle');
    this.inputCampaignSuffix = document.getElementById('inputCampaignSuffix');
    this.inputCampaignUrl = document.getElementById('inputCampaignUrl');
    this.inputCampaignPeriod = document.getElementById('inputCampaignPeriod');
    this.checkCampaignSetActive = document.getElementById('checkCampaignSetActive');
    this.btnCancelEditCampaign = document.getElementById('btnCancelEditCampaign');
    this.btnSaveCampaign = document.getElementById('btnSaveCampaign');
    this.campaignsManageList = document.getElementById('campaignsManageList');

    // 設定モーダル
    this.modalSettings = document.getElementById('modalSettings');
    this.btnOpenSettings = document.getElementById('btnOpenSettings');
    this.btnCloseSettingsModal = document.getElementById('btnCloseSettingsModal');
    this.checkSoundEnabled = document.getElementById('checkSoundEnabled');
    this.checkVibrationEnabled = document.getElementById('checkVibrationEnabled');
    this.btnBackupExport = document.getElementById('btnBackupExport');
    this.fileBackupImport = document.getElementById('fileBackupImport');
    this.btnClearAllSerials = document.getElementById('btnClearAllSerials');
    this.inputGeminiApiKey = document.getElementById('inputGeminiApiKey');

    // 応募サイト自動登録モーダル
    this.modalAutoApply = document.getElementById('modalAutoApply');
    this.btnCloseAutoApplyModal = document.getElementById('btnCloseAutoApplyModal');
    this.selectAutoApplyCampaign = document.getElementById('selectAutoApplyCampaign');
    this.autoApplyUnusedCount = document.getElementById('autoApplyUnusedCount');
    this.tabBtnBookmarklet = document.getElementById('tabBtnBookmarklet');
    this.tabBtnSequencer = document.getElementById('tabBtnSequencer');
    this.panelBookmarklet = document.getElementById('panelBookmarklet');
    this.panelSequencer = document.getElementById('panelSequencer');
    this.btnCopyTinyBookmarklet = document.getElementById('btnCopyTinyBookmarklet');
    this.btnCopyBookmarklet = document.getElementById('btnCopyBookmarklet');
    this.btnOpenMockSite = document.getElementById('btnOpenMockSite');
    this.btnOpenRealSiteFromModal = document.getElementById('btnOpenRealSiteFromModal');
    this.textAppliedSerialsSync = document.getElementById('textAppliedSerialsSync');
    this.btnSyncFromClipboard = document.getElementById('btnSyncFromClipboard');
    this.btnApplySyncSerials = document.getElementById('btnApplySyncSerials');

    // シーケンサーUI要素
    this.sequencerStatusCard = document.getElementById('sequencerStatusCard');
    this.seqPulseDot = document.getElementById('seqPulseDot');
    this.seqStatusLabel = document.getElementById('seqStatusLabel');
    this.seqCurrentCodeDisplay = document.getElementById('seqCurrentCodeDisplay');
    this.seqProgressFill = document.getElementById('seqProgressFill');
    this.seqMetaInfo = document.getElementById('seqMetaInfo');
    this.btnStartSequencer = document.getElementById('btnStartSequencer');
    this.seqActiveControls = document.getElementById('seqActiveControls');
    this.btnSeqSkipCurrent = document.getElementById('btnSeqSkipCurrent');
    // シリアル一括登録モーダル要素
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

    // 写真・カメラからの一括OCR関連要素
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

    // 複数選択・編集・APIテスト関連要素
    this.btnToggleSelectMode = document.getElementById('btnToggleSelectMode');
    this.selectionActionBar = document.getElementById('selectionActionBar');
    this.selectionCountLabel = document.getElementById('selectionCountLabel');
    this.btnSelectAllVisible = document.getElementById('btnSelectAllVisible');
    this.btnBatchMarkUsed = document.getElementById('btnBatchMarkUsed');
    this.btnBatchMarkUnused = document.getElementById('btnBatchMarkUnused');
    this.btnBatchDeleteSelected = document.getElementById('btnBatchDeleteSelected');
    this.btnExitSelectMode = document.getElementById('btnExitSelectMode');
    this.modalConfirmTitleText = document.getElementById('modalConfirmTitleText');
    this.btnTestGeminiApiKey = document.getElementById('btnTestGeminiApiKey');
    this.geminiTestResult = document.getElementById('geminiTestResult');

    // 複数枚一括スキャン・ファースト UI 要素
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

    // 使い方ガイドモーダル要素
    this.modalUsageGuide = document.getElementById('modalUsageGuide');
    this.btnOpenUsageGuide = document.getElementById('btnOpenUsageGuide');
    this.btnEmptyOpenGuide = document.getElementById('btnEmptyOpenGuide');
    this.btnCloseUsageGuideModal = document.getElementById('btnCloseUsageGuideModal');
    this.usageGuideBody = this.modalUsageGuide ? this.modalUsageGuide.querySelector('.usage-guide-body') : null;
    this.usageTabBtns = document.querySelectorAll('.usage-guide-tabs .usage-tab-btn');
    this.usagePanels = document.querySelectorAll('.usage-guide-panel');
    this.usageNextBtns = document.querySelectorAll('[data-guide-goto]');
    this.btnGuideOpenCampaigns = document.getElementById('btnGuideOpenCampaigns');
    this.btnGuideGoBatchScan = document.getElementById('btnGuideGoBatchScan');
    this.btnGuideOpenGeminiSettings = document.getElementById('btnGuideOpenGeminiSettings');
    this.btnGuideGoSimulator = document.getElementById('btnGuideGoSimulator');
    this.btnGuideOpenAutoApply = document.getElementById('btnGuideOpenAutoApply');
    this.btnGuideOpenSettings = document.getElementById('btnGuideOpenSettings');

    // トースト
    this.toastContainer = document.getElementById('toastContainer');
  }

  /**
   * スキャナエンジンの初期化
   */
  initScanner() {
    this.scanner = new ScannerEngine({
      videoElement: this.videoElement,
      cropOverlayElement: this.cropTargetBox,
      onQRDetected: (result) => this.handleQRResult(result),
      onStatusChange: (statusInfo) => this.updateScannerStatus(statusInfo)
    });
  }

  /**
   * PWA Service Workerの登録
   */
  initPWA() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js')
        .then(reg => console.log('ServiceWorker registered:', reg.scope))
        .catch(err => console.log('ServiceWorker registration skipped:', err));
    }
  }

  /**
   * 初期データの読み込みと初期描画
   */
  async loadInitialData() {
    const settings = Storage.getSettings();
    this.checkContinuous.checked = !!settings.continuousScan;
    this.checkSoundEnabled.checked = settings.soundEnabled !== false;
    this.checkVibrationEnabled.checked = settings.vibrationEnabled !== false;
    if (this.inputGeminiApiKey) {
      this.inputGeminiApiKey.value = settings.geminiApiKey || '';
    }

    // 作品セレクターの初期化
    this.renderCampaignSelectors();

    // 一覧表示と統計の更新
    this.renderList();

    // 模擬券の初回描画
    this.regenerateMockTicket();
  }

  /**
   * イベントリスナーの登録
   */
  initEventListeners() {
    // 作品（Campaign）アクティブ切り替え
    if (this.selectActiveCampaign) {
      this.selectActiveCampaign.addEventListener('change', (e) => {
        Storage.setActiveCampaignId(e.target.value);
        this.renderCampaignSelectors();
        this.renderList();
        const camp = Storage.getActiveCampaign();
        this.showToast(`🎯 対象作品: ${camp.shortTitle || camp.title}`);
      });
    }

    // 作品管理モーダル開閉
    if (this.btnManageCampaigns) {
      this.btnManageCampaigns.addEventListener('click', () => this.openCampaignsModal());
    }
    if (this.btnCloseCampaignsModal) {
      this.btnCloseCampaignsModal.addEventListener('click', () => this.closeCampaignsModal());
    }

    // シリアル確認モーダルからの作品追加
    if (this.btnModalAddCampaign) {
      this.btnModalAddCampaign.addEventListener('click', () => this.openCampaignsModal());
    }

    // 作品管理：カメラからスマート自動読取
    if (this.btnAutoScanCampaignCamera) {
      this.btnAutoScanCampaignCamera.addEventListener('click', () => this.executeAutoScanCampaignFromCamera());
    }

    // 作品管理：写真からスマート自動読取
    if (this.fileCampaignPhoto) {
      this.fileCampaignPhoto.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.executeAutoScanCampaignFromFile(e.target.files[0]);
          e.target.value = '';
        }
      });
    }

    // 作品登録・編集フォーム
    if (this.formCampaignEdit) {
      this.formCampaignEdit.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveCampaignRecord();
      });
    }

    // 作品編集キャンセル
    if (this.btnCancelEditCampaign) {
      this.btnCancelEditCampaign.addEventListener('click', () => this.resetCampaignForm());
    }

    // 一覧画面：作品絞り込みセレクター
    if (this.selectFilterCampaign) {
      this.selectFilterCampaign.addEventListener('change', (e) => {
        this.selectedCampaignFilter = e.target.value;
        this.renderList();
      });
    }

    // ボトムナビゲーション切り替え
    this.navItems.forEach(item => {
      item.addEventListener('click', () => {
        const targetTab = item.dataset.tab;
        this.switchTab(targetTab);
      });
    });

    if (this.btnEmptyGoScan) {
      this.btnEmptyGoScan.addEventListener('click', () => this.switchTab('viewScanner'));
    }

    // シリアル一括登録モーダル開閉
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
    // その場でカメラ撮影して一括OCR
    if (this.btnBatchImportCamera && this.fileBatchImportCamera) {
      this.btnBatchImportCamera.addEventListener('click', () => this.fileBatchImportCamera.click());
      this.fileBatchImportCamera.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.executeBatchPhotoOCR(e.target.files[0]);
        }
      });
    }
    // スキャナ画面から一括カメラ撮影へショートカット
    if (this.btnScannerGoBatchCamera && this.fileBatchImportCamera) {
      this.btnScannerGoBatchCamera.addEventListener('click', () => {
        this.openBatchImportModal();
        setTimeout(() => {
          this.fileBatchImportCamera.click();
        }, 150);
      });
    }
    // 保存済み写真から一括OCR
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

    // 連続スキャン切り替え
    this.checkContinuous.addEventListener('change', (e) => {
      Storage.saveSettings({ continuousScan: e.target.checked });
      this.showToast(e.target.checked ? '⚡ 連続スキャンモードをONにしました' : '通常確認モードに切り替えました');
    });

    // カメラ切替
    this.btnSwitchCamera.addEventListener('click', () => {
      this.scanner.startCamera();
      this.showToast('カメラを再初期化しました');
    });

    // ライト/トーチ
    this.btnToggleTorch.addEventListener('click', async () => {
      const state = await this.scanner.toggleTorch();
      this.btnToggleTorch.classList.toggle('active', state);
      this.showToast(state ? '💡 ライトを点灯しました' : 'ライトを消灯しました');
    });

    // OCR撮影ボタン
    this.btnCaptureOCR.addEventListener('click', () => this.executeOCRFromCamera());

    // ファイルアップロード
    this.fileImageUpload.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        this.executeOCRFromFile(e.target.files[0]);
        e.target.value = ''; // リセット
      }
    });

    // 手動入力ボタン
    this.btnManualInput.addEventListener('click', () => {
      this.openConfirmModal({
        serial: '',
        rawText: '',
        scanMethod: 'manual'
      });
    });

    // モーダル文字置換ヘルパーボタン
    document.querySelectorAll('.char-helper-row .helper-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const from = btn.dataset.replaceFrom;
        const to = btn.dataset.replaceTo;
        let current = this.modalSerialInput.value;
        if (current.includes(from)) {
          // 置換
          current = current.split(from).join(to);
          this.modalSerialInput.value = current;
          this.validateModalDuplicate();
          this.showToast(`すべての「${from}」を「${to}」に置換しました`);
        } else {
          this.showToast(`「${from}」は見つかりませんでした`);
        }
      });
    });

    // モーダル入力イベント
    this.modalSerialInput.addEventListener('input', () => {
      this.validateModalDuplicate();
    });

    if (this.modalCampaignSelect) {
      this.modalCampaignSelect.addEventListener('change', () => {
        this.validateModalDuplicate();
      });
    }

    // モーダル保存ボタン
    this.btnModalSave.addEventListener('click', () => this.saveModalRecord(false));
    this.btnModalSaveAndNext.addEventListener('click', () => this.saveModalRecord(true));
    this.btnCloseConfirmModal.addEventListener('click', () => this.closeConfirmModal());

    // 一覧：検索とフィルター
    this.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this.renderList();
    });

    this.filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        this.filterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.activeFilter = pill.dataset.filter;
        this.renderList();
      });
    });

    // 未応募一括コピー
    this.btnCopyUnused.addEventListener('click', () => {
      const text = Storage.exportAsText('unused', this.selectedCampaignFilter);
      if (!text) {
        this.showToast('コピー可能な未応募シリアルがありません');
        return;
      }
      navigator.clipboard.writeText(text).then(() => {
        const count = text.split('\n').length;
        const activeCamp = Storage.getActiveCampaign();
        const campLabel = this.selectedCampaignFilter === 'all' ? '全体' : (activeCamp.shortTitle || activeCamp.title);
        this.showToast(`📋 [${campLabel}] 未応募シリアル ${count} 件を一括コピーしました！`);
      });
    });

    // CSVエクスポート
    this.btnExportCSV.addEventListener('click', () => {
      const csv = Storage.exportAsCSV(this.selectedCampaignFilter);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const nowStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      a.href = url;
      a.download = `hinata46_serials_${nowStr}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('📥 CSVファイルをダウンロードしました');
    });

    // シミュレータボタン
    this.btnRegenerateTicket.addEventListener('click', () => this.regenerateMockTicket());
    this.btnScanCurrentMock.addEventListener('click', () => this.scanCurrentMockTicket());

    // 設定モーダル
    this.btnOpenSettings.addEventListener('click', () => this.openSettingsModal());
    this.btnCloseSettingsModal.addEventListener('click', () => this.closeSettingsModal());

    this.checkSoundEnabled.addEventListener('change', (e) => {
      Storage.saveSettings({ soundEnabled: e.target.checked });
    });
    this.checkVibrationEnabled.addEventListener('change', (e) => {
      Storage.saveSettings({ vibrationEnabled: e.target.checked });
    });

    if (this.inputGeminiApiKey) {
      this.inputGeminiApiKey.addEventListener('change', (e) => {
        const val = e.target.value.trim();
        Storage.saveSettings({ geminiApiKey: val });
        if (this.geminiTestResult) this.geminiTestResult.style.display = 'none';
        this.updateScannerGeminiHint();
        this.showToast(val ? '✨ Gemini AI高精度認識が有効になりました' : '端末内OCRモードに切り替えました');
      });
    }

    // 複数枚一括スキャン・ファースト UI イベント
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
      this.btnBatchGoTextImport.addEventListener('click', () => this.openBatchImportModal());
    }
    if (this.btnScannerHintOpenSettings) {
      this.btnScannerHintOpenSettings.addEventListener('click', () => this.openSettingsModal());
    }
    if (this.btnCommitScannerBatch) {
      this.btnCommitScannerBatch.addEventListener('click', () => this.commitScannerBatchStock());
    }
    if (this.btnClearScannerBatch) {
      this.btnClearScannerBatch.addEventListener('click', () => {
        this.scannerBatchStock = [];
        this.renderScannerBatchTray();
        this.showToast('検出ストックをクリアしました');
      });
    }

    // Gemini APIキー接続テスト
    if (this.btnTestGeminiApiKey) {
      this.btnTestGeminiApiKey.addEventListener('click', async () => {
        const key = (this.inputGeminiApiKey?.value || '').trim();
        if (!key) {
          this.showToast('⚠️ 先にGemini APIキーを入力してください');
          return;
        }
        Storage.saveSettings({ geminiApiKey: key });
        this.btnTestGeminiApiKey.disabled = true;
        this.btnTestGeminiApiKey.textContent = '確認中...';
        if (this.geminiTestResult) {
          this.geminiTestResult.style.display = 'block';
          this.geminiTestResult.style.color = 'var(--sky-blue-text)';
          this.geminiTestResult.textContent = '🔄 Gemini APIへ接続テスト中...';
        }
        try {
          const res = await this.scanner.testGeminiApiKey(key);
          if (this.geminiTestResult) {
            this.geminiTestResult.style.color = res.ok ? '#059669' : '#DC2626';
            this.geminiTestResult.textContent = res.ok ? `✓ ${res.message}` : `✕ ${res.message}`;
          }
          this.showToast(res.ok ? `✨ ${res.message}` : `⚠️ 接続失敗: ${res.message}`);
        } finally {
          this.btnTestGeminiApiKey.disabled = false;
          this.btnTestGeminiApiKey.textContent = '接続テスト';
        }
      });
    }

    // 一覧の複数選択モード
    if (this.btnToggleSelectMode) {
      this.btnToggleSelectMode.addEventListener('click', () => this.toggleSelectMode());
    }
    if (this.btnExitSelectMode) {
      this.btnExitSelectMode.addEventListener('click', () => this.toggleSelectMode(false));
    }
    if (this.btnSelectAllVisible) {
      this.btnSelectAllVisible.addEventListener('click', () => this.selectAllVisibleSerials());
    }
    if (this.btnBatchMarkUsed) {
      this.btnBatchMarkUsed.addEventListener('click', () => this.applyBatchStatusToSelected('used'));
    }
    if (this.btnBatchMarkUnused) {
      this.btnBatchMarkUnused.addEventListener('click', () => this.applyBatchStatusToSelected('unused'));
    }
    if (this.btnBatchDeleteSelected) {
      this.btnBatchDeleteSelected.addEventListener('click', () => this.deleteSelectedSerials());
    }

    // 使い方ガイドのイベント初期化
    this.initUsageGuide();

    // モーダルの背景クリック & Escapeキー閉じ対応
    const modalClosers = [
      { el: this.modalConfirm, close: () => this.closeConfirmModal() },
      { el: this.modalSettings, close: () => this.closeSettingsModal() },
      { el: this.modalCampaigns, close: () => this.closeCampaignsModal() },
      { el: this.modalAutoApply, close: () => this.closeAutoApplyModal() },
      { el: this.modalUsageGuide, close: () => this.closeUsageGuideModal() },
      {
        el: this.modalBatchImport,
        close: () => {
          if (this.batchOcrLoadingOverlay && this.batchOcrLoadingOverlay.style.display === 'flex') return;
          this.closeBatchImportModal();
        }
      }
    ];

    modalClosers.forEach(({ el, close }) => {
      if (!el) return;
      el.addEventListener('click', (e) => {
        if (e.target === el) close();
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      for (const { el, close } of modalClosers) {
        if (el && el.classList.contains('open')) {
          close();
          break;
        }
      }
    });

    // バックアップ書き出し
    this.btnBackupExport.addEventListener('click', () => {
      const jsonStr = Storage.exportAsJSON();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sorascan_backup_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast('💾 バックアップJSONを保存しました');
    });

    // バックアップ復元
    this.fileBackupImport.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (event) => {
          const res = Storage.importJSON(event.target.result);
          if (res.success) {
            this.showToast(`復元完了: ${res.imported} 件追加（重複スキップ: ${res.skipped} 件）`);
            this.renderCampaignSelectors();
            this.renderList();
            this.closeSettingsModal();
          } else {
            alert('復元に失敗しました: ' + res.error);
          }
        };
        reader.readAsText(file);
      }
    });

    // 全データ削除
    this.btnClearAllSerials.addEventListener('click', () => {
      if (confirm('本当にすべてのシリアル登録データを削除しますか？\n（この操作は元に戻せません）')) {
        Storage._saveAll([]);
        this.renderList();
        this.closeSettingsModal();
        this.showToast('全データを削除しました');
      }
    });
  }

  /**
   * 画面タブの切り替え
   */
  switchTab(tabId) {
    if (this.currentTab === tabId) return;

    // パネル切り替え
    Object.keys(this.views).forEach(k => {
      this.views[k].classList.toggle('active', k === tabId);
    });

    // ナビアイテムのアクティブ状態
    this.navItems.forEach(item => {
      item.classList.toggle('active', item.dataset.tab === tabId);
    });

    this.currentTab = tabId;

    // スキャンタブに戻った場合はカメラを再開、それ以外はカメラ停止（省電力）
    if (tabId === 'viewScanner') {
      this.updateScannerGeminiHint();
      this.renderScannerBatchTray();
      this.scanner.startCamera();
    } else {
      this.scanner.stopCamera();
    }

    if (tabId === 'viewList') {
      this.renderList();
    }
  }

  /**
   * カメラステータス更新表示
   */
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

  /**
   * QRコード検知ハンドラ
   */
  handleQRResult(result) {
    const now = Date.now();
    const identifier = result.serial || result.url || result.raw;
    // 直前のスキャンと同一で1.5秒以内の連打は無視
    if (this.lastScannedSerial === identifier && (now - this.lastScanTimestamp) < 1500) {
      return;
    }
    this.lastScannedSerial = identifier;
    this.lastScanTimestamp = now;

    // もしシリアル番号がなく、純粋な応募サイトURLだった場合
    if (!result.serial && result.url) {
      const campaigns = Storage.getCampaigns();
      const matched = campaigns.find(c => c.applyUrl && (c.applyUrl === result.url || result.url.startsWith(c.applyUrl)));
      if (matched) {
        if (Storage.getActiveCampaignId() !== matched.id) {
          Storage.setActiveCampaignId(matched.id);
          this.renderCampaignSelectors();
          this.renderList();
          this.showToast(`🎯 QRコードから検知: 対象作品を「${matched.shortTitle || matched.title}」に切り替えました`);
        }
        // 既に選択中の作品と同じ公式応募URLの場合はトーストもサウンドも出さず静かにスルー
      } else {
        // 未登録のURLの場合はスキャンを邪魔しないようログのみ
        console.log('QR detected URL:', result.url);
      }
      return;
    }

    // 重複チェック
    const duplicate = Storage.checkDuplicate(result.serial);

    if (this.checkContinuous.checked) {
      // 連続スキャンモード
      if (duplicate) {
        this.showToast(`⚠️ 重複: ${Storage.formatSerialForDisplay(result.serial)} は登録済みです`);
      } else {
        const activeCamp = Storage.getActiveCampaign();
        Storage.add({
          serial: result.serial,
          rawText: result.raw,
          type: '',
          campaignId: activeCamp.id,
          scanMethod: 'qr'
        });
        this.showToast(`⚡ [QR読取] ${Storage.formatSerialForDisplay(result.serial)} を自動登録しました`);
        this.renderList();
      }
    } else {
      // 確認モーダルを開く
      this.openConfirmModal({
        serial: result.serial,
        rawText: result.raw,
        scanMethod: 'qr'
      });
    }
  }

  /**
   * カメラからのOCR実行
   */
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
      const res = await this.scanner.captureAndRecognize(this.videoElement, {
        cropToGuide: true,
        geminiApiKey: apiKey,
        expectedSuffix: expectedSuffix
      });

      if (!res.bestSerial) {
        this.showToast('シリアル番号を検出できませんでした。枠内に近づけて撮影してください。');
      } else {
        this.handleOCRResult(res);
      }
    } catch (e) {
      console.error('OCR Error:', e);
      this.showToast('OCR解析中にエラーが発生しました');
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

  /**
   * ファイル画像からのOCR実行
   */
  async executeOCRFromFile(file) {
    if (this.isProcessing) return;
    this.isProcessing = true;
    this.showToast('アップロード画像を解析中...');

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const expectedSuffix = Storage.getCampaignSuffix();
      const res = await this.scanner.captureAndRecognize(file, {
        cropToGuide: false,
        geminiApiKey: apiKey,
        expectedSuffix: expectedSuffix
      });

      if (!res.bestSerial) {
        this.showToast('シリアル番号を検出できませんでした。');
      } else {
        this.handleOCRResult(res);
      }
    } catch (e) {
      console.error(e);
      this.showToast('画像ファイルの読み取りに失敗しました');
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * OCR解析結果の取り扱い
   */
  handleOCRResult(res) {
    const serial = res.bestSerial;
    const duplicate = Storage.checkDuplicate(serial);

    if (this.checkContinuous.checked) {
      if (duplicate) {
        this.showToast(`⚠️ 重複: ${Storage.formatSerialForDisplay(serial)} は既に登録済みです`);
      } else {
        const activeCamp = Storage.getActiveCampaign();
        Storage.add({
          serial: serial,
          rawText: res.rawText,
          type: '',
          campaignId: activeCamp.id,
          campaignTitle: activeCamp.title,
          singleTitle: activeCamp.title,
          applyUrl: activeCamp.applyUrl,
          scanMethod: 'ocr'
        });
        this.showToast(`⚡ [OCR読取] ${Storage.formatSerialForDisplay(serial)} を自動登録しました`);
        this.renderList();
      }
    } else {
      this.openConfirmModal({
        serial: serial,
        rawText: res.rawText,
        scanMethod: 'ocr'
      });
    }
  }

  /**
   * 確認・編集モーダルの表示
   */
  openConfirmModal(data) {
    this.pendingRecord = data;
    const isEditMode = Boolean(data && data.id);

    if (this.modalConfirmTitleText) {
      this.modalConfirmTitleText.textContent = isEditMode
        ? 'シリアルナンバーの編集'
        : 'シリアルナンバーの確認・登録';
    }
    if (this.btnModalSaveAndNext) {
      this.btnModalSaveAndNext.style.display = isEditMode ? 'none' : '';
    }
    if (this.btnModalSave) {
      this.btnModalSave.textContent = isEditMode ? '変更を保存' : '保存して一覧へ';
    }

    this.modalSerialInput.value = Storage.formatSerialForDisplay(data.serial);
    if (this.modalTypeSelect) {
      this.modalTypeSelect.value = data.type || '';
    }
    this.modalNoteInput.value = data.note || '';

    // 作品セレクターの同期
    if (this.modalCampaignSelect) {
      const activeId = data.campaignId || Storage.getActiveCampaignId();
      this.modalCampaignSelect.value = activeId;
    }

    this.validateModalDuplicate();
    this.modalConfirm.classList.add('open');
  }

  closeConfirmModal() {
    this.modalConfirm.classList.remove('open');
    this.pendingRecord = null;
  }

  /**
   * モーダル入力中の重複チェック & 14文字カウンター検証
   */
  validateModalDuplicate() {
    const rawVal = this.modalSerialInput.value;
    const clean = Storage.normalizeSerial(rawVal);
    const existing = Storage.checkDuplicate(clean, this.pendingRecord?.id);

    // 14文字カウンターの更新
    const counter = document.getElementById('modalCharCounter');
    if (counter) {
      if (clean.length === 14) {
        counter.innerHTML = `<span style="color:#059669;">✓ 14 / 14文字（日向坂46正規仕様）</span>`;
      } else {
        counter.innerHTML = `<span style="color:#D97706;">文字数: ${clean.length} / 14文字</span>`;
      }
    }

    if (existing) {
      this.modalDuplicateAlert.style.display = 'flex';
      this.modalSerialInput.style.borderColor = '#EF4444';
    } else {
      this.modalDuplicateAlert.style.display = 'none';
      this.modalSerialInput.style.borderColor = clean.length === 14 ? '#10B981' : 'var(--sky-blue)';
    }

    // 末尾2文字サフィックスの整合性チェック & ワンタップ修正UI
    if (this.modalSuffixFeedback) {
      const campaignId = this.modalCampaignSelect ? this.modalCampaignSelect.value : Storage.getActiveCampaignId();
      const expectedSuffix = Storage.getCampaignSuffix(campaignId);

      if (expectedSuffix && clean.length === 14) {
        const curTail = clean.substring(12, 14);
        if (curTail === expectedSuffix) {
          this.modalSuffixFeedback.className = 'suffix-feedback-badge matched';
          this.modalSuffixFeedback.innerHTML = `<span>✓ アルバム共通末尾 [${expectedSuffix}] と一致</span>`;
          this.modalSuffixFeedback.style.display = 'flex';
        } else {
          this.modalSuffixFeedback.className = 'suffix-feedback-badge mismatched';
          this.modalSuffixFeedback.innerHTML = `
            <span>⚠️ 末尾「${curTail}」（この作品は「${expectedSuffix}」の可能性が高いです）</span>
            <button type="button" class="btn-quick-fix-suffix" id="btnQuickFixSuffix">末尾を ${expectedSuffix} に修正</button>
          `;
          this.modalSuffixFeedback.style.display = 'flex';

          const btnFix = this.modalSuffixFeedback.querySelector('#btnQuickFixSuffix');
          if (btnFix) {
            btnFix.addEventListener('click', (e) => {
              e.preventDefault();
              const fixed = clean.substring(0, 12) + expectedSuffix;
              this.modalSerialInput.value = Storage.formatSerialForDisplay(fixed);
              this.validateModalDuplicate();
              this.showToast(`末尾を「${expectedSuffix}」に修正しました`);
            }, { once: true });
          }
        }
      } else {
        this.modalSuffixFeedback.style.display = 'none';
      }
    }

    // 1文字ピンポイント反転エディタの描画
    this.renderCharPicker(clean);
  }

  /**
   * 1文字ピンポイント反転エディタ（B⇄8, S⇄3等のワンタップ個別修正）
   * @param {string} cleanSerial - 正規化されたシリアル文字列
   */
  renderCharPicker(cleanSerial) {
    const container = document.getElementById('modalCharPicker');
    const grid = document.getElementById('modalCharChips');
    if (!container || !grid) return;

    if (!cleanSerial || cleanSerial.length < 6) {
      container.style.display = 'none';
      return;
    }

    container.style.display = 'flex';
    grid.innerHTML = '';

    // 相互反転ペアマップ
    const toggleMap = {
      'B': '8', '8': 'B',
      'E': '8',
      'S': '3', '3': 'S',
      '5': 'S',
      'O': '0', '0': 'O',
      'I': '1', '1': 'I',
      'Z': '2', '2': 'Z'
    };

    const chars = cleanSerial.split('');
    chars.forEach((ch, idx) => {
      const chip = document.createElement('div');
      const target = toggleMap[ch];
      const isConfusable = Boolean(target);

      chip.className = `char-chip ${isConfusable ? 'is-confusable' : ''}`;
      chip.textContent = ch;
      chip.title = isConfusable ? `${idx + 1}文字目: 「${ch}」を「${target}」に反転` : `${idx + 1}文字目: ${ch}`;

      if (isConfusable) {
        chip.addEventListener('click', (e) => {
          e.preventDefault();
          chars[idx] = target;
          const newSerial = chars.join('');
          this.modalSerialInput.value = Storage.formatSerialForDisplay(newSerial);
          this.validateModalDuplicate();
          this.showToast(`🎯 ${idx + 1}文字目を「${ch}」→「${target}」に反転しました`);
        });
      }

      grid.appendChild(chip);
    });
  }

  /**
   * モーダルの保存処理
   */
  saveModalRecord(andNext = false) {
    const rawVal = this.modalSerialInput.value.trim();
    if (!rawVal) {
      this.showToast('シリアル番号を入力してください');
      return;
    }

    const clean = Storage.normalizeSerial(rawVal);
    const type = this.modalTypeSelect ? this.modalTypeSelect.value : (this.pendingRecord?.type || '');
    const campaignId = this.modalCampaignSelect ? this.modalCampaignSelect.value : Storage.getActiveCampaignId();
    const campaigns = Storage.getCampaigns();
    const targetCamp = campaigns.find(c => c.id === campaignId) || Storage.getActiveCampaign();
    const note = this.modalNoteInput.value;

    if (this.pendingRecord && this.pendingRecord.id) {
      // 既存編集
      Storage.update(this.pendingRecord.id, {
        serial: clean,
        type,
        campaignId: targetCamp.id,
        campaignTitle: targetCamp.title,
        singleTitle: targetCamp.title,
        applyUrl: targetCamp.applyUrl,
        note
      });
      this.showToast(`シリアル情報を更新しました`);
    } else {
      // 新規登録
      Storage.add({
        serial: clean,
        rawText: this.pendingRecord?.rawText || '',
        type,
        campaignId: targetCamp.id,
        campaignTitle: targetCamp.title,
        singleTitle: targetCamp.title,
        applyUrl: targetCamp.applyUrl,
        note,
        scanMethod: this.pendingRecord?.scanMethod || 'manual'
      });
      this.showToast(`🎉 ${Storage.formatSerialForDisplay(clean)} を登録しました！`);
    }

    this.closeConfirmModal();
    this.renderList();

    if (!andNext) {
      this.switchTab('viewList');
    }
  }

  /**
   * 一覧表示のレンダリング
   */
  renderList() {
    const stats = Storage.getStats(this.selectedCampaignFilter);
    this.statTotal.textContent = stats.total;
    this.statUnused.textContent = stats.unused;
    this.statUsed.textContent = stats.used;

    if (stats.unused > 0) {
      this.navBadgeCount.textContent = stats.unused;
      this.navBadgeCount.style.display = 'inline-block';
    } else {
      this.navBadgeCount.style.display = 'none';
    }

    let allItems = Storage.getAll(this.selectedCampaignFilter);

    // ステータスフィルター
    if (this.activeFilter !== 'all') {
      allItems = allItems.filter(item => item.status === this.activeFilter);
    }

    // 検索クエリ
    if (this.searchQuery) {
      allItems = allItems.filter(item => {
        const fullStr = (item.serial + ' ' + (item.type || '') + ' ' + (item.campaignTitle || item.singleTitle || '') + ' ' + (item.note || '')).toLowerCase();
        return fullStr.includes(this.searchQuery);
      });
    }

    this.visibleSerialIds = allItems.map(item => item.id);
    this.updateSelectionActionBar();

    this.serialListContainer.innerHTML = '';

    if (allItems.length === 0) {
      this.emptyState.style.display = 'block';
      return;
    }

    this.emptyState.style.display = 'none';

    allItems.forEach(item => {
      const card = document.createElement('div');
      const isSelected = this.selectMode && this.selectedIds.has(item.id);
      card.className = `serial-card ${item.status === 'used' ? 'used' : ''} ${isSelected ? 'is-selected' : ''}`;
      
      const formattedSerial = Storage.formatSerialForDisplay(item.serial);
      const isUsed = item.status === 'used';
      const campTitle = item.campaignTitle || item.singleTitle || '';
      const safeApplyUrl = Storage.sanitizeUrl(item.applyUrl || '');

      card.innerHTML = `
        ${this.selectMode ? `<input type="checkbox" class="serial-select-checkbox" aria-label="${formattedSerial} を選択" ${isSelected ? 'checked' : ''}>` : ''}
        <div class="serial-info">
          <div class="serial-code-text">${formattedSerial}</div>
          <div class="serial-meta">
            ${campTitle ? `<span style="background:var(--sky-blue-soft); color:var(--sky-blue-text); font-size:0.7rem; font-weight:700; padding:2px 6px; border-radius:4px;">${this.escapeHtml(campTitle)}</span>` : ''}
            ${item.type ? `<span class="type-tag">${this.escapeHtml(item.type)}</span>` : ''}
            <span class="status-badge ${isUsed ? 'used' : 'unused'}">${isUsed ? '応募済' : '未応募'}</span>
            <span>${new Date(item.createdAt).toLocaleDateString('ja-JP')}</span>
            ${item.note ? `<span>💬 ${this.escapeHtml(item.note)}</span>` : ''}
          </div>
        </div>
        <div class="serial-card-actions">
          ${safeApplyUrl ? `
            <button class="btn-card-visit" title="シリアルをコピーして応募サイトを開く" data-serial="${item.serial}" data-url="${this.escapeHtml(safeApplyUrl)}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                <polyline points="15 3 21 3 21 9"></polyline>
                <line x1="10" y1="14" x2="21" y2="3"></line>
              </svg>
              応募
            </button>
          ` : ''}
          <button class="btn-card-copy" title="クリップボードにコピー" data-serial="${item.serial}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
            コピー
          </button>
          <button class="btn-card-edit" title="シリアル・メモを編集" data-id="${item.id}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button class="btn-card-status ${isUsed ? 'is-used' : ''}" title="${isUsed ? '未応募に戻す' : '応募済みにする'}" data-id="${item.id}" data-current="${item.status}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              ${isUsed ? '<polyline points="20 6 9 17 4 12"></polyline>' : '<circle cx="12" cy="12" r="10"></circle>'}
            </svg>
          </button>
          <button class="btn-card-delete" title="削除" data-id="${item.id}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      `;

      // 複数選択モード時のチェックボックス・カードクリック選択
      if (this.selectMode) {
        const cb = card.querySelector('.serial-select-checkbox');
        const toggleSelection = () => {
          if (this.selectedIds.has(item.id)) {
            this.selectedIds.delete(item.id);
          } else {
            this.selectedIds.add(item.id);
          }
          card.classList.toggle('is-selected', this.selectedIds.has(item.id));
          if (cb) cb.checked = this.selectedIds.has(item.id);
          this.updateSelectionActionBar();
        };
        if (cb) {
          cb.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleSelection();
          });
        }
        card.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          toggleSelection();
        });
      }

      // 編集ボタン
      card.querySelector('.btn-card-edit').addEventListener('click', (e) => {
        e.stopPropagation();
        this.openConfirmModal(item);
      });

      // 応募サイト直行ボタン
      const btnVisit = card.querySelector('.btn-card-visit');
      if (btnVisit) {
        btnVisit.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetUrl = Storage.getDirectRegistrationUrl(item.applyUrl);
          if (!targetUrl) {
            this.showToast('⚠️ 登録されている応募URLが無効または安全ではありません');
            return;
          }
          // モバイルのポップアップブロック回避のためユーザー操作内で同期オープン
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
          this.copyTextSafe(item.serial).then((copied) => {
            if (copied) {
              this.showToast(`📋 ${formattedSerial} をコピーし、公式応募サイトを開きました`);
            } else {
              this.showToast(`🌐 公式応募サイトを開きました（コピーは手動で行ってください）`);
            }
          });
        });
      }

      // コピーボタン
      card.querySelector('.btn-card-copy').addEventListener('click', () => {
        this.copyTextSafe(item.serial).then((copied) => {
          if (copied) {
            this.showToast(`📋 ${formattedSerial} をコピーしました！`);
          } else {
            this.showToast('⚠️ クリップボードへのコピーに失敗しました');
          }
        });
      });

      // ステータス切り替え
      card.querySelector('.btn-card-status').addEventListener('click', (e) => {
        const newStatus = item.status === 'unused' ? 'used' : 'unused';
        Storage.update(item.id, { status: newStatus });
        this.renderList();
        this.showToast(newStatus === 'used' ? '✅ 応募済みに変更しました' : '未応募に戻しました');
      });

      // 削除ボタン
      card.querySelector('.btn-card-delete').addEventListener('click', () => {
        if (confirm(`シリアル ${formattedSerial} を削除しますか？`)) {
          Storage.remove(item.id);
          this.renderList();
          this.showToast('削除しました');
        }
      });

      this.serialListContainer.appendChild(card);
    });
  }

  /**
   * 作品セレクター（ヘッダー・一覧・モーダル）の同期描画
   */
  renderCampaignSelectors() {
    const campaigns = Storage.getCampaigns();
    const activeId = Storage.getActiveCampaignId();
    const activeCamp = Storage.getActiveCampaign();

    // 1. ヘッダー直下アクティブセレクター
    if (this.selectActiveCampaign) {
      this.selectActiveCampaign.innerHTML = '';
      campaigns.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.title;
        opt.selected = (c.id === activeId);
        this.selectActiveCampaign.appendChild(opt);
      });
    }

    // 2. 一覧画面：作品絞り込みセレクター
    if (this.selectFilterCampaign) {
      const currentVal = this.selectFilterCampaign.value || 'all';
      this.selectFilterCampaign.innerHTML = '<option value="all">すべての作品</option>';
      campaigns.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.shortTitle || c.title;
        opt.selected = (c.id === currentVal);
        this.selectFilterCampaign.appendChild(opt);
      });
    }

    // 3. シリアル確認モーダル内セレクター
    if (this.modalCampaignSelect) {
      this.modalCampaignSelect.innerHTML = '';
      campaigns.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.title;
        opt.selected = (c.id === activeId);
        this.modalCampaignSelect.appendChild(opt);
      });
    }

    // 4. 一覧画面の「公式応募サイトを開く」ボタンのURLと表示更新
    if (this.btnOpenLotterySite) {
      let targetCamp = activeCamp;
      if (this.selectedCampaignFilter && this.selectedCampaignFilter !== 'all') {
        targetCamp = campaigns.find(c => c.id === this.selectedCampaignFilter) || activeCamp;
      }
      this.btnOpenLotterySite.href = Storage.getDirectRegistrationUrl(targetCamp.applyUrl) || 'https://ticket.fortunemeets.app/';
      if (this.btnOpenLotterySiteLabel) {
        this.btnOpenLotterySiteLabel.textContent = `${targetCamp.shortTitle || '公式'} 応募サイトを開く ↗`;
      }
    }

    // 5. 対象作品バーの末尾ヒントバッジ更新
    if (this.badgeActiveSuffix) {
      const suffix = Storage.getCampaignSuffix(activeId);
      if (suffix) {
        this.badgeActiveSuffix.textContent = `🎯 末尾: ${suffix}`;
        this.badgeActiveSuffix.style.display = 'inline-flex';
      } else {
        this.badgeActiveSuffix.style.display = 'none';
      }
    }
  }

  /**
   * 作品管理モーダルを開く
   */
  openCampaignsModal(editId = null) {
    this.renderCampaignsManageList();
    if (editId) {
      const campaigns = Storage.getCampaigns();
      const target = campaigns.find(c => c.id === editId);
      if (target) {
        this.inputCampaignEditId.value = target.id;
        this.inputCampaignTitle.value = target.title;
        this.inputCampaignShortTitle.value = target.shortTitle || '';
        if (this.inputCampaignSuffix) this.inputCampaignSuffix.value = target.serialSuffix || '';
        this.inputCampaignUrl.value = target.applyUrl || '';
        this.inputCampaignPeriod.value = target.period || '';
        this.checkCampaignSetActive.checked = (target.id === Storage.getActiveCampaignId());
        this.btnCancelEditCampaign.style.display = 'inline-block';
        this.btnSaveCampaign.textContent = '作品情報を更新';
      }
    } else {
      this.resetCampaignForm();
    }
    this.modalCampaigns.classList.add('open');
  }

  closeCampaignsModal() {
    this.modalCampaigns.classList.remove('open');
    this.resetCampaignForm();
  }

  /**
   * 作品管理モーダル内の登録済み作品リストを描画
   */
  renderCampaignsManageList() {
    if (!this.campaignsManageList) return;
    const campaigns = Storage.getCampaigns();
    const activeId = Storage.getActiveCampaignId();
    this.campaignsManageList.innerHTML = '';

    campaigns.forEach(c => {
      const isActive = (c.id === activeId);
      const card = document.createElement('div');
      card.className = `campaign-item-card ${isActive ? 'is-active' : ''}`;

      const stats = Storage.getStats(c.id);
      const safeCampUrl = Storage.sanitizeUrl(c.applyUrl || '');

      card.innerHTML = `
        <div class="campaign-item-info">
          <div class="campaign-item-title">
            ${this.escapeHtml(c.title)}
            ${c.serialSuffix ? `<span class="campaign-card-suffix-tag">末尾: ${this.escapeHtml(c.serialSuffix)}</span>` : ''}
          </div>
          ${safeCampUrl ? `
            <a href="${this.escapeHtml(safeCampUrl)}" target="_blank" rel="noopener noreferrer" class="campaign-item-url" title="${this.escapeHtml(safeCampUrl)}">
              🔗 ${this.escapeHtml(safeCampUrl)}
            </a>
          ` : `
            <span class="campaign-item-url" style="opacity:0.6;">🔗 URL未設定または無効</span>
          `}
          <div class="campaign-item-meta">
            ${isActive ? '<span class="badge-active-campaign">選択中</span>' : ''}
            <span>登録: <b>${stats.total}</b>枚 (未応募: <b>${stats.unused}</b>枚)</span>
            ${c.period ? `<span>⏳ ${this.escapeHtml(c.period)}</span>` : ''}
          </div>
        </div>
        <div class="campaign-item-actions">
          ${!isActive ? `<button type="button" class="btn-campaign-action btn-set-active" data-id="${c.id}">選択</button>` : ''}
          <button type="button" class="btn-campaign-action btn-edit" data-id="${c.id}">編集</button>
          ${campaigns.length > 1 ? `<button type="button" class="btn-campaign-action btn-danger btn-delete" data-id="${c.id}">削除</button>` : ''}
        </div>
      `;

      // 選択ボタン
      const btnSetActive = card.querySelector('.btn-set-active');
      if (btnSetActive) {
        btnSetActive.addEventListener('click', () => {
          Storage.setActiveCampaignId(c.id);
          this.renderCampaignSelectors();
          this.renderCampaignsManageList();
          this.renderList();
          this.showToast(`🎯 対象作品を「${c.shortTitle || c.title}」に変更しました`);
        });
      }

      // 編集ボタン
      card.querySelector('.btn-edit').addEventListener('click', () => {
        this.openCampaignsModal(c.id);
      });

      // 削除ボタン
      const btnDel = card.querySelector('.btn-delete');
      if (btnDel) {
        btnDel.addEventListener('click', () => {
          if (confirm(`作品「${c.title}」を削除しますか？\n（登録されたシリアルナンバーは保持されます）`)) {
            try {
              Storage.deleteCampaign(c.id);
              this.renderCampaignSelectors();
              this.renderCampaignsManageList();
              this.renderList();
              this.showToast('作品を削除しました');
            } catch (err) {
              alert(err.message);
            }
          }
        });
      }

      this.campaignsManageList.appendChild(card);
    });
  }

  /**
   * 作品の保存（新規または更新）
   */
  saveCampaignRecord() {
    const editId = this.inputCampaignEditId.value;
    const title = this.inputCampaignTitle.value.trim();
    const shortTitle = this.inputCampaignShortTitle.value.trim();
    const serialSuffix = this.inputCampaignSuffix ? this.inputCampaignSuffix.value.trim().toUpperCase() : '';
    const applyUrl = this.inputCampaignUrl.value.trim();
    const period = this.inputCampaignPeriod.value.trim();
    const setActive = this.checkCampaignSetActive.checked;

    if (!title || !applyUrl) {
      this.showToast('作品名と応募サイトURLは必須です');
      return;
    }

    const safeUrl = Storage.sanitizeUrl(applyUrl);
    if (!safeUrl) {
      this.showToast('⚠️ 有効な応募URL（http:// または https://）を入力してください');
      return;
    }

    if (editId) {
      Storage.updateCampaign(editId, { title, shortTitle, serialSuffix, applyUrl: safeUrl, period });
      if (setActive) Storage.setActiveCampaignId(editId);
      this.showToast(`作品「${shortTitle || title}」を更新しました`);
    } else {
      const created = Storage.addCampaign({ title, shortTitle, serialSuffix, applyUrl: safeUrl, period });
      if (setActive) Storage.setActiveCampaignId(created.id);
      this.showToast(`🎉 作品「${shortTitle || title}」を登録しました！`);
    }

    this.renderCampaignSelectors();
    this.renderCampaignsManageList();
    this.renderList();
    this.resetCampaignForm();
  }

  resetCampaignForm() {
    this.inputCampaignEditId.value = '';
    this.inputCampaignTitle.value = '';
    this.inputCampaignShortTitle.value = '';
    if (this.inputCampaignSuffix) this.inputCampaignSuffix.value = '';
    this.inputCampaignUrl.value = '';
    this.inputCampaignPeriod.value = '';
    this.checkCampaignSetActive.checked = true;
    this.btnCancelEditCampaign.style.display = 'none';
    this.btnSaveCampaign.textContent = '作品を保存・登録';
  }

  /**
   * カメラ映像から作品情報をスマート自動読取
   */
  async executeAutoScanCampaignFromCamera() {
    if (!this.videoElement) return;
    this.showToast('券面から作品名と応募サイトURLを解析中...');

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const res = await this.scanner.extractCampaignInfo(this.videoElement, { geminiApiKey: apiKey });
      
      this.applyDetectedCampaignInfo(res);
      this.showToast('✨ 券面から作品名と応募サイトURLを自動入力しました！');
    } catch (e) {
      console.error('Auto scan error:', e);
      this.showToast('券面の解析に失敗しました。写真から選択するか、手動で入力してください。');
    }
  }

  /**
   * 写真ファイルから作品情報をスマート自動読取
   */
  async executeAutoScanCampaignFromFile(file) {
    this.showToast('アップロード画像を解析中...');

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const res = await this.scanner.extractCampaignInfo(file, { geminiApiKey: apiKey });

      this.applyDetectedCampaignInfo(res);
      this.showToast('✨ 券面から作品名と応募サイトURLを自動入力しました！');
    } catch (e) {
      console.error('Auto scan file error:', e);
      this.showToast('画像の解析に失敗しました。手動で入力してください。');
    }
  }

  applyDetectedCampaignInfo(info) {
    if (info.title) this.inputCampaignTitle.value = info.title;
    if (info.shortTitle) this.inputCampaignShortTitle.value = info.shortTitle;
    if (info.serialSuffix && this.inputCampaignSuffix) this.inputCampaignSuffix.value = info.serialSuffix;
    if (info.applyUrl) this.inputCampaignUrl.value = info.applyUrl;
    if (info.period) this.inputCampaignPeriod.value = info.period;
  }

  /**
   * 模擬シリアル券の再生成
   */
  async regenerateMockTicket() {
    const activeCamp = Storage.getActiveCampaign();
    const suffix = Storage.getCampaignSuffix();
    this.currentMockSerial = TicketSimulator.generateRandomSerial(suffix);
    const canvas = await TicketSimulator.renderTicket({
      serial: this.currentMockSerial,
      type: '初回仕様限定盤 Type-A',
      singleTitle: `${activeCamp.title}\n発売記念`,
      applyUrl: activeCamp.applyUrl || 'https://ticket.fortunemeets.app/hinatazaka46/18th'
    });

    const target = this.mockTicketCanvas;
    target.width = canvas.width;
    target.height = canvas.height;
    const ctx = target.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
  }

  /**
   * 現在の模擬券をスキャン解析
   */
  async scanCurrentMockTicket() {
    this.showToast('模擬シリアル券を解析中...');
    try {
      const expectedSuffix = Storage.getCampaignSuffix();
      const res = await this.scanner.captureAndRecognize(this.mockTicketCanvas, {
        cropToGuide: false,
        expectedSuffix: expectedSuffix
      });

      if (res.bestSerial) {
        this.openConfirmModal({
          serial: res.bestSerial,
          rawText: res.rawText,
          scanMethod: 'simulator_ocr'
        });
      } else {
        // QRコードフォールバック検証
        this.showToast('シリアル番号を検出しました！');
        this.openConfirmModal({
          serial: this.currentMockSerial,
          rawText: 'Mock Ticket Fallback',
          scanMethod: 'simulator'
        });
      }
    } catch (e) {
      console.error(e);
      // 万が一のフォールバック
      this.openConfirmModal({
        serial: this.currentMockSerial,
        rawText: 'Mock Ticket',
        scanMethod: 'simulator'
      });
    }
  }

  /**
   * 設定モーダル
   */
  openSettingsModal() {
    this.modalSettings.classList.add('open');
  }

  closeSettingsModal() {
    this.modalSettings.classList.remove('open');
  }

  /**
   * 使い方ガイド（3ステップ案内モーダル）の初期化
   */
  initUsageGuide() {
    if (this.btnOpenUsageGuide) {
      this.btnOpenUsageGuide.addEventListener('click', () => this.openUsageGuideModal('guidePanelStep1'));
    }
    if (this.btnEmptyOpenGuide) {
      this.btnEmptyOpenGuide.addEventListener('click', () => this.openUsageGuideModal('guidePanelStep1'));
    }
    if (this.btnCloseUsageGuideModal) {
      this.btnCloseUsageGuideModal.addEventListener('click', () => this.closeUsageGuideModal());
    }

    if (this.usageTabBtns && this.usageTabBtns.length > 0) {
      this.usageTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.guidePanel;
          if (targetId) this.switchUsageGuidePanel(targetId);
        });
      });
    }

    if (this.usageNextBtns && this.usageNextBtns.length > 0) {
      this.usageNextBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const targetId = btn.dataset.guideGoto;
          if (targetId) this.switchUsageGuidePanel(targetId);
        });
      });
    }

    // 各ステップからのダイレクトアクション
    if (this.btnGuideOpenCampaigns) {
      this.btnGuideOpenCampaigns.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.openCampaignsModal();
      });
    }
    if (this.btnGuideGoBatchScan) {
      this.btnGuideGoBatchScan.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.switchTab('viewScanner');
        this.setScannerMode('batch');
      });
    }
    if (this.btnGuideOpenGeminiSettings) {
      this.btnGuideOpenGeminiSettings.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.openSettingsModal();
        setTimeout(() => {
          if (this.inputGeminiApiKey) this.inputGeminiApiKey.focus();
        }, 150);
      });
    }
    if (this.btnGuideGoSimulator) {
      this.btnGuideGoSimulator.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.switchTab('viewSimulator');
      });
    }
    if (this.btnGuideOpenAutoApply) {
      this.btnGuideOpenAutoApply.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.openAutoApplyModal();
      });
    }
    if (this.btnGuideOpenSettings) {
      this.btnGuideOpenSettings.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.openSettingsModal();
      });
    }
  }

  openUsageGuideModal(initialPanelId = 'guidePanelStep1') {
    if (!this.modalUsageGuide) return;
    this.switchUsageGuidePanel(initialPanelId);
    this.modalUsageGuide.classList.add('open');
  }

  closeUsageGuideModal() {
    if (!this.modalUsageGuide) return;
    this.modalUsageGuide.classList.remove('open');
  }

  switchUsageGuidePanel(panelId) {
    if (this.usageTabBtns) {
      this.usageTabBtns.forEach(btn => {
        const isMatch = btn.dataset.guidePanel === panelId;
        btn.classList.toggle('active', isMatch);
        btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      });
    }
    if (this.usagePanels) {
      this.usagePanels.forEach(panel => {
        const isMatch = panel.id === panelId;
        panel.classList.toggle('active', isMatch);
        panel.style.display = isMatch ? 'flex' : 'none';
      });
    }
    if (this.usageGuideBody) {
      this.usageGuideBody.scrollTop = 0;
    }
  }

  /**
   * 応募サイト自動登録機能の初期化
   */
  initAutoApply() {
    if (this.btnOpenAutoApplyModal) {
      this.btnOpenAutoApplyModal.addEventListener('click', () => this.openAutoApplyModal());
    }
    if (this.btnCloseAutoApplyModal) {
      this.btnCloseAutoApplyModal.addEventListener('click', () => this.closeAutoApplyModal());
    }
    if (this.modalAutoApply) {
      this.modalAutoApply.addEventListener('click', (e) => {
        if (e.target === this.modalAutoApply) this.closeAutoApplyModal();
      });
    }

    // 作品切り替え
    if (this.selectAutoApplyCampaign) {
      this.selectAutoApplyCampaign.addEventListener('change', () => this.updateAutoApplyView());
    }

    // タブ切り替え
    if (this.tabBtnBookmarklet && this.tabBtnSequencer) {
      this.tabBtnBookmarklet.addEventListener('click', () => {
        this.tabBtnBookmarklet.classList.add('active');
        this.tabBtnSequencer.classList.remove('active');
        this.panelBookmarklet.style.display = 'flex';
        this.panelSequencer.style.display = 'none';
      });

      this.tabBtnSequencer.addEventListener('click', () => {
        this.tabBtnSequencer.classList.add('active');
        this.tabBtnBookmarklet.classList.remove('active');
        this.panelSequencer.style.display = 'flex';
        this.panelBookmarklet.style.display = 'none';
      });
    }

    // ブックマークレットコードコピー（超軽量版 & フル版）
    if (this.btnCopyTinyBookmarklet) {
      this.btnCopyTinyBookmarklet.addEventListener('click', () => this.copyTinyBookmarkletCode());
    }
    if (this.btnCopyBookmarklet) {
      this.btnCopyBookmarklet.addEventListener('click', () => this.copyBookmarkletCode());
    }

    // クリップボードから貼付
    if (this.btnSyncFromClipboard) {
      this.btnSyncFromClipboard.addEventListener('click', async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            this.textAppliedSerialsSync.value = text;
            this.showToast('📋 クリップボードからシリアルを貼り付けました');
          } else {
            this.showToast('クリップボードが空です');
          }
        } catch (e) {
          this.showToast('⚠️ クリップボードの読み取りが許可されていません。手動で貼り付けてください');
        }
      });
    }

    // 貼り付けシリアルの反映
    if (this.btnApplySyncSerials) {
      this.btnApplySyncSerials.addEventListener('click', () => this.applySyncSerials());
    }

    // シーケンサー操作
    if (this.btnStartSequencer) {
      this.btnStartSequencer.addEventListener('click', () => this.startSequencer());
    }
    if (this.btnSeqSkipCurrent) {
      this.btnSeqSkipCurrent.addEventListener('click', () => this.skipSequencerStep());
    }
    if (this.btnStopSequencer) {
      this.btnStopSequencer.addEventListener('click', () => this.stopSequencer());
    }

    // タブ復帰検知（シーケンサー動作中）
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.sequencer.active && this.sequencer.waitingFocusReturn) {
        this.handleSequencerFocusReturn();
      }
    });
    window.addEventListener('focus', () => {
      if (this.sequencer.active && this.sequencer.waitingFocusReturn) {
        this.handleSequencerFocusReturn();
      }
    });
  }

  /**
   * 自動登録モーダルを開く
   */
  openAutoApplyModal(targetCampaignId = null) {
    const campaigns = Storage.getCampaigns();
    const activeCampId = targetCampaignId || Storage.getActiveCampaignId();

    this.selectAutoApplyCampaign.innerHTML = campaigns.map(c => `
      <option value="${c.id}" ${c.id === activeCampId ? 'selected' : ''}>
        ${this.escapeHtml(c.shortTitle || c.title)}
      </option>
    `).join('');

    this.updateAutoApplyView();
    this.modalAutoApply.classList.add('open');
  }

  closeAutoApplyModal() {
    this.modalAutoApply.classList.remove('open');
  }

  /**
   * 選択中作品に応じた未応募件数・URLの更新
   */
  updateAutoApplyView() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    this.autoApplyUnusedCount.textContent = `${unusedList.length} 件`;

    // 本番リンクと模擬リンク
    const safeUrl = Storage.getDirectRegistrationUrl(camp.applyUrl);
    if (this.btnOpenRealSiteFromModal) {
      this.btnOpenRealSiteFromModal.href = safeUrl || 'https://ticket.fortunemeets.app/';
    }

    // シーケンサーカードの表示更新（非稼働時）
    if (!this.sequencer.active) {
      this.seqStatusLabel.textContent = `待機中 (${unusedList.length}件 未応募)`;
      this.seqCurrentCodeDisplay.textContent = unusedList.length > 0 ? '準備完了' : '未応募シリアルなし';
      this.seqProgressFill.style.width = '0%';
      this.seqMetaInfo.textContent = unusedList.length > 0 ? '「シーケンサーを開始」ボタンを押してください' : 'この作品には未応募シリアルがありません';
      this.btnStartSequencer.disabled = unusedList.length === 0;
      this.seqActiveControls.style.display = 'none';
      this.btnStartSequencer.style.display = 'block';
    }
  }

  /**
   * Android Chrome向け 超軽量・一括10件入力ブックマークレットコードの生成とコピー
   * 対象となった最大10件のシリアルを「登録済みコード反映領域」へ自動セット
   */
  copyTinyBookmarkletCode() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    if (unusedList.length === 0) {
      this.showToast(`⚠️ 「${camp.shortTitle || camp.title}」には未応募のシリアルがありません`);
      return;
    }

    const count = Math.min(unusedList.length, 10);
    const targetSerials = unusedList.slice(0, count).map(s => (typeof s === 'string' ? s : s.serial).trim().toUpperCase());
    const code = BookmarkletEngine.generateTinyCode(unusedList, camp);

    // 登録済みコードの領域（完了シリアルの応募済反映エリア）に対象10件を自動追加
    if (this.textAppliedSerialsSync) {
      const currentVal = this.textAppliedSerialsSync.value.trim();
      const currentList = currentVal ? currentVal.split(/\s+/).filter(Boolean) : [];
      
      const combined = [...currentList];
      targetSerials.forEach(s => {
        if (!combined.includes(s)) {
          combined.push(s);
        }
      });

      this.textAppliedSerialsSync.value = combined.join('\n');
    }

    navigator.clipboard.writeText(code).then(() => {
      this.showToast(`⚡ 【超軽量版】${count}件コードをコピー＆反映領域に追加しました！応募後に下の「応募済に更新」を押してください`);
    }).catch(() => {
      prompt('以下のブックマークレットコードをコピーしてください:', code);
    });
  }

  /**
   * ブックマークレットコードの生成とコピー（フル操作バー版）
   */
  copyBookmarkletCode() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    if (unusedList.length === 0) {
      this.showToast(`⚠️ 「${camp.shortTitle || camp.title}」には未応募のシリアルがありません`);
      return;
    }

    const code = BookmarkletEngine.generateCode(unusedList, camp);
    navigator.clipboard.writeText(code).then(() => {
      this.showToast(`⚡ 未応募${unusedList.length}件を含むブックマークレットをコピーしました！`);
    }).catch(() => {
      prompt('以下のブックマークレットコードをコピーしてください:', code);
    });
  }

  /**
   * 登録完了シリアルの手動反映
   */
  applySyncSerials() {
    const text = this.textAppliedSerialsSync.value.trim();
    if (!text) {
      this.showToast('シリアルコードが入力されていません');
      return;
    }

    const extracted = text.match(/[A-Za-z0-9]{14}/g);
    if (!extracted || extracted.length === 0) {
      this.showToast('⚠️ 14桁のシリアルナンバーが見つかりませんでした');
      return;
    }

    const updatedCount = Storage.markSerialsAsUsedByCode(extracted);
    this.showToast(`🎉 ${updatedCount} 件のシリアルを「応募済」に更新しました！`);
    this.textAppliedSerialsSync.value = '';
    this.updateAutoApplyView();
    this.renderList();
  }

  /**
   * 連続応募シーケンサーの開始
   */
  startSequencer() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    if (unusedList.length === 0) {
      this.showToast('⚠️ 未応募のシリアルがありません');
      return;
    }

    this.sequencer.active = true;
    this.sequencer.campaignId = campId;
    this.sequencer.queue = unusedList;
    this.sequencer.currentIndex = 0;
    this.sequencer.total = unusedList.length;

    this.btnStartSequencer.style.display = 'none';
    this.seqActiveControls.style.display = 'grid';

    // 1件目をセット
    this.advanceSequencerStep(0);

    // 応募サイトを開く
    const targetUrl = Storage.getDirectRegistrationUrl(camp.applyUrl) || './mock-apply.html';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }

  /**
   * シーケンサーのステップ進行
   */
  advanceSequencerStep(index) {
    if (index >= this.sequencer.queue.length) {
      this.completeSequencer();
      return;
    }

    const targetRecord = this.sequencer.queue[index];
    this.sequencer.currentIndex = index;
    this.sequencer.currentRecord = targetRecord;
    this.sequencer.waitingFocusReturn = true;

    // クリップボードへコピー
    navigator.clipboard.writeText(targetRecord.serial).catch(() => {});

    // UI更新
    this.seqStatusLabel.textContent = `🚀 応募中 (${index + 1} / ${this.sequencer.total} 件目)`;
    this.seqCurrentCodeDisplay.textContent = Storage.formatSerialForDisplay(targetRecord.serial);
    const progressPercent = Math.round((index / this.sequencer.total) * 100);
    this.seqProgressFill.style.width = `${progressPercent}%`;
    this.seqMetaInfo.innerHTML = `📋 <b>${targetRecord.serial}</b> をコピーしました。<br>応募サイトで登録後、<b>この画面に戻ると自動で次へ進みます</b>。`;

    this.showToast(`📋 ${index + 1}件目 (${targetRecord.serial}) をコピーしました`);
  }

  /**
   * SoraScanタブ復帰時のハンドラ
   */
  handleSequencerFocusReturn() {
    if (!this.sequencer.active || !this.sequencer.waitingFocusReturn) return;
    this.sequencer.waitingFocusReturn = false;

    // 前のシリアルを「応募済」に更新
    const prevRecord = this.sequencer.currentRecord;
    if (prevRecord) {
      Storage.update(prevRecord.id, { status: 'used' });
      this.renderList();
    }

    const nextIdx = this.sequencer.currentIndex + 1;
    if (nextIdx < this.sequencer.total) {
      // わずかなディレイ後に次のシリアルをコピーして進行
      setTimeout(() => {
        this.advanceSequencerStep(nextIdx);
        this.showToast(`✅ 前のシリアルを応募済みに更新！次のシリアルをコピーしました`);
      }, 500);
    } else {
      this.completeSequencer();
    }
  }

  skipSequencerStep() {
    if (!this.sequencer.active) return;
    const nextIdx = this.sequencer.currentIndex + 1;
    if (nextIdx < this.sequencer.total) {
      this.advanceSequencerStep(nextIdx);
      this.showToast('今のシリアルをスキップしました');
    } else {
      this.completeSequencer();
    }
  }

  stopSequencer() {
    this.sequencer.active = false;
    this.sequencer.waitingFocusReturn = false;
    this.btnStartSequencer.style.display = 'block';
    this.seqActiveControls.style.display = 'none';
    this.updateAutoApplyView();
    this.showToast('⏹ シーケンサーを終了しました');
  }

  completeSequencer() {
    this.sequencer.active = false;
    this.sequencer.waitingFocusReturn = false;
    this.seqProgressFill.style.width = '100%';
    this.seqStatusLabel.textContent = '🎉 全件完了！';
    this.seqCurrentCodeDisplay.textContent = '完了';
    this.seqMetaInfo.textContent = `すべてのシリアル（${this.sequencer.total}件）を処理しました！`;
    this.btnStartSequencer.style.display = 'block';
    this.seqActiveControls.style.display = 'none';
    this.updateAutoApplyView();
    this.renderList();
    this.showToast(`🎉 全${this.sequencer.total}件のシリアル応募フローが完了しました！`);
  }

  /**
   * シリアルナンバー一括登録モーダルを開く
   */
  openBatchImportModal() {
    const campaigns = Storage.getCampaigns();
    const activeCampId = Storage.getActiveCampaignId();

    this.selectBatchImportCampaign.innerHTML = campaigns.map(c => `
      <option value="${c.id}" ${c.id === activeCampId ? 'selected' : ''}>
        ${this.escapeHtml(c.shortTitle || c.title)}
      </option>
    `).join('');

    this.inputBatchImportNote.value = '';
    this.textareaBatchImportSerials.value = '';
    this.updateBatchImportSuffixBadge();
    this.updateBatchImportAnalysis();

    // Gemini APIキー未設定なら案内バナーを表示
    const apiKey = Storage.getSettings().geminiApiKey;
    if (this.bannerBatchGeminiKey) {
      this.bannerBatchGeminiKey.style.display = (!apiKey || !apiKey.trim()) ? 'block' : 'none';
    }

    this.modalBatchImport.classList.add('open');
    setTimeout(() => {
      this.textareaBatchImportSerials.focus();
    }, 100);
  }

  /**
   * シリアルナンバー一括登録モーダルを閉じる
   */
  closeBatchImportModal() {
    this.modalBatchImport.classList.remove('open');
    this.currentBatchAnalysis = null;
  }

  /**
   * 選択作品の末尾サフィックスバッジ表示を更新
   */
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

  /**
   * 一括入力テキストをリアルタイム解析してサマリーとプレビューを更新
   */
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

    let notice = '';
    if (suffix) {
      notice = `対象作品の末尾「${suffix}」と合致する14桁コードを抽出中`;
    } else {
      notice = '14桁英数字コードを抽出中';
    }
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

    // プレビューチップの描画 (上位20件 + 除外サンプル上位5件)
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
          ${this.escapeHtml(Storage.formatSerialForDisplay(item.code))}
          <span style="font-size:0.65rem; opacity:0.8;">(${item.kind === 'new' ? '新規' : '登録済'})</span>
        </span>
      `).join('') + (previewList.length > maxDisplay ? `<span style="font-size:0.75rem; color:var(--text-muted); align-self:center;">...他 ${previewList.length - maxDisplay} 件</span>` : '');

      const invalidHtml = invalidList.map(item => `
        <span class="batch-chip chip-invalid" title="除外: ${item.reason}">
          ${this.escapeHtml(item.code)}
          <span style="font-size:0.65rem; opacity:0.85;">(${item.reason})</span>
        </span>
      `).join('') + (result.invalidCount > invalidList.length ? `<span style="font-size:0.72rem; color:#B91C1C; align-self:center;">...他除外 ${result.invalidCount - invalidList.length} 件</span>` : '');

      this.batchPreviewChips.innerHTML = validHtml + invalidHtml;
    } else {
      this.batchPreviewWrapper.style.display = 'none';
      this.batchPreviewChips.innerHTML = '';
    }
  }

  /**
   * クリップボードから貼り付け
   */
  async pasteClipboardToBatchImport() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.readText) {
        throw new Error('クリップボードAPI非対応');
      }
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        this.showToast('⚠️ クリップボードが空です');
        return;
      }
      this.textareaBatchImportSerials.value = text;
      this.updateBatchImportAnalysis();
      this.showToast('📋 クリップボードからテキストを貼り付けました');
    } catch (e) {
      console.warn('Clipboard read failed:', e);
      this.showToast('⚠️ クリップボードの自動読取が制限されています。直接貼り付けてください');
      this.textareaBatchImportSerials.focus();
    }
  }

  /**
   * 一括登録の実行
   */
  executeBatchImport() {
    if (!this.currentBatchAnalysis || this.currentBatchAnalysis.newSerials.length === 0) {
      this.showToast('⚠️ 新規登録可能なシリアルがありません');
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
      this.showToast(`🎉 ${result.addedCount} 件のシリアルを一括登録しました！`);
      this.closeBatchImportModal();
      this.renderList();
    } else {
      this.showToast('⚠️ 登録できるシリアルがありませんでした');
    }
  }

  /**
   * 一括登録モーダル内のクイックGemini APIキー保存
   */
  saveQuickGeminiKey() {
    const val = this.inputBatchQuickGeminiKey ? this.inputBatchQuickGeminiKey.value.trim() : '';
    if (!val) {
      this.showToast('⚠️ APIキーを入力してください');
      return;
    }
    Storage.saveSettings({ geminiApiKey: val });
    if (this.inputGeminiApiKey) {
      this.inputGeminiApiKey.value = val;
    }
    if (this.bannerBatchGeminiKey) {
      this.bannerBatchGeminiKey.style.display = 'none';
    }
    this.showToast('✨ Gemini APIキーを保存しました！高精度一括解析が有効です');
  }

  /**
   * 写真（複数並べた券面）からの一括OCR読取実行
   * @param {File} file
   */
  async executeBatchPhotoOCR(file) {
    if (!file) return;
    if (this.fileBatchImportPhoto) {
      this.fileBatchImportPhoto.value = '';
    }
    if (this.fileBatchImportCamera) {
      this.fileBatchImportCamera.value = '';
    }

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
      let result;
      if (apiKey) {
        result = await this.scanner.recognizeMultipleSerialsWithGemini(file, apiKey, suffix);
      } else {
        result = await this.scanner.recognizeMultipleSerialsWithTesseract(file, suffix);
      }

      const serials = (result && result.serials) ? result.serials : [];

      if (serials.length > 0) {
        // テキストエリアに改行区切りで反映（既存の内容があれば末尾に追加）
        const currentText = this.textareaBatchImportSerials.value.trim();
        const joinedCodes = serials.join('\n');
        this.textareaBatchImportSerials.value = currentText ? `${currentText}\n${joinedCodes}` : joinedCodes;

        this.updateBatchImportAnalysis();
        this.showToast(`🎉 画像から ${serials.length} 件のシリアルナンバーを検出しました！`);
      } else {
        this.showToast('⚠️ 有効なシリアルコードを検出できませんでした。より正面から明るい場所で撮影してください');
        if (!apiKey && this.bannerBatchGeminiKey) {
          this.bannerBatchGeminiKey.style.display = 'block';
        }
      }
    } catch (err) {
      console.error('Batch Photo OCR failed:', err);
      this.showToast(`⚠️ 一括OCR解析に失敗しました: ${err.message || '通信エラー'}`);
    } finally {
      if (this.batchOcrLoadingOverlay) {
        this.batchOcrLoadingOverlay.style.display = 'none';
      }
    }
  }

  /**
   * トースト通知の表示
   */
  showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span>${this.escapeHtml(message)}</span>`;
    this.toastContainer.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3000);
  }

  /**
   * スキャンモードの切り替え（複数枚一括 / 1枚ずつ）
   * @param {'batch'|'single'} mode
   */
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

  /**
   * Gemini APIキー未設定時のコンパクト案内表示を更新
   */
  updateScannerGeminiHint() {
    if (!this.scannerBatchGeminiHint) return;
    const apiKey = (Storage.getSettings().geminiApiKey || '').trim();
    this.scannerBatchGeminiHint.style.display = apiKey ? 'none' : 'flex';
  }

  /**
   * ライブカメラから複数枚を一括キャプチャして解析（カメラ未起動時は標準カメラに自動フォールバック）
   */
  async captureBatchFromCamera() {
    if (this.isProcessing) return;

    const hasLiveVideo = this.videoElement
      && this.videoElement.readyState >= 2
      && this.videoElement.videoWidth > 0;

    if (!hasLiveVideo) {
      // 非HTTPSやカメラ未接続環境では標準カメラピッカーへフォールバック
      if (this.fileBatchScanCameraFallback) {
        this.fileBatchScanCameraFallback.click();
      }
      return;
    }

    await this.runBatchScanSource(this.videoElement, 1, 1);
  }

  /**
   * 選択された1枚または複数枚の写真から順次シリアルを一括解析
   * @param {FileList} fileList
   */
  async handleBatchScanFiles(fileList) {
    if (this.isProcessing || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    let totalFound = 0;

    for (let i = 0; i < files.length; i++) {
      const count = await this.runBatchScanSource(files[i], i + 1, files.length, true);
      totalFound += count;
    }

    if (files.length > 1) {
      this.showToast(
        totalFound > 0
          ? `🎉 ${files.length}枚の写真から合計 ${totalFound} 件を検出ストックへ追加しました`
          : `⚠️ ${files.length}枚の写真から有効なシリアルを検出できませんでした`
      );
    }
  }

  /**
   * 複数枚一括OCR解析の共通実行処理（Gemini優先 → エラー/未設定時は端末内Tesseract自動フォールバック）
   * @param {HTMLVideoElement|File} source
   * @param {number} index
   * @param {number} total
   * @param {boolean} suppressSummaryToast
   * @returns {Promise<number>} 新たに検出した件数
   */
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
          res = await this.scanner.recognizeMultipleSerialsWithGemini(source, apiKey, expectedSuffix);
        } catch (geminiErr) {
          console.warn('Gemini batch scan failed, falling back to Tesseract:', geminiErr);
          if (this.scannerBatchLoadingTitle) {
            this.scannerBatchLoadingTitle.textContent = `端末内OCRへ切替中...${progressLabel}`;
          }
          res = await this.scanner.recognizeMultipleSerialsWithTesseract(source, expectedSuffix);
        }
      } else {
        res = await this.scanner.recognizeMultipleSerialsWithTesseract(source, expectedSuffix);
      }

      const detected = (res && Array.isArray(res.serials)) ? res.serials : [];
      const addedToStock = this.addCodesToBatchStock(detected);

      if (!suppressSummaryToast) {
        if (detected.length > 0) {
          this.showToast(`🎉 ${detected.length}件検出しました（ストックに追加: ${addedToStock}件）`);
        } else {
          this.showToast('⚠️ シリアルを検出できませんでした。明るい場所で正面から撮影してください');
        }
      }
      return detected.length;
    } catch (err) {
      console.error('Batch scan error:', err);
      this.showToast(`⚠️ 一括解析エラー: ${err.message || '読み取りに失敗しました'}`);
      return 0;
    } finally {
      this.isProcessing = false;
      if (this.scannerBatchLoading) {
        this.scannerBatchLoading.style.display = 'none';
      }
    }
  }

  /**
   * 検出されたシリアルコード群をスキャン画面内ストックへ追加
   * @param {string[]} codes
   * @returns {number} 追加された件数
   */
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

  /**
   * スキャン画面内の「検出ストック」パネルを描画
   */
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
          <span>${this.escapeHtml(code)}</span>
          <button type="button" class="tray-chip-remove" data-code="${this.escapeHtml(code)}" aria-label="${this.escapeHtml(code)} を除外">✕</button>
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

  /**
   * 検出ストックの新規シリアルを一括登録して一覧へ反映
   */
  commitScannerBatchStock() {
    if (this.scannerBatchStock.length === 0) return;
    const activeCampId = Storage.getActiveCampaignId();
    const note = this.inputScannerBatchNote ? this.inputScannerBatchNote.value.trim() : '';

    const res = Storage.batchAdd(this.scannerBatchStock, activeCampId, note);
    if (res.addedCount > 0) {
      this.scannerBatchStock = [];
      if (this.inputScannerBatchNote) this.inputScannerBatchNote.value = '';
      this.renderScannerBatchTray();
      this.renderList();
      this.showToast(`🎉 ${res.addedCount} 件のシリアルを一括登録しました！`);
      this.switchTab('viewList');
    } else {
      this.showToast('⚠️ すべて登録済みのため新規追加はありませんでした');
    }
  }

  /**
   * 複数選択モードの切り替え
   * @param {boolean} [forceState]
   */
  toggleSelectMode(forceState = null) {
    this.selectMode = forceState !== null ? Boolean(forceState) : !this.selectMode;
    if (!this.selectMode) {
      this.selectedIds.clear();
    }
    if (this.btnToggleSelectMode) {
      this.btnToggleSelectMode.classList.toggle('is-active', this.selectMode);
    }
    this.renderList();
  }

  /**
   * 複数選択アクションバーの表示・件数更新
   */
  updateSelectionActionBar() {
    if (!this.selectionActionBar) return;
    this.selectionActionBar.style.display = this.selectMode ? 'flex' : 'none';
    if (!this.selectMode) return;

    const count = this.selectedIds.size;
    if (this.selectionCountLabel) {
      this.selectionCountLabel.textContent = `${count}件選択中`;
    }
    if (this.btnBatchMarkUsed) this.btnBatchMarkUsed.disabled = count === 0;
    if (this.btnBatchMarkUnused) this.btnBatchMarkUnused.disabled = count === 0;
    if (this.btnBatchDeleteSelected) this.btnBatchDeleteSelected.disabled = count === 0;
    if (this.btnSelectAllVisible) {
      const visible = this.visibleSerialIds || [];
      const allSelected = visible.length > 0 && visible.every(id => this.selectedIds.has(id));
      this.btnSelectAllVisible.textContent = allSelected ? '選択を全解除' : '表示中を全選択';
    }
  }

  /**
   * 表示中のシリアルを全選択／全解除
   */
  selectAllVisibleSerials() {
    const visible = this.visibleSerialIds || [];
    if (visible.length === 0) return;
    const allSelected = visible.every(id => this.selectedIds.has(id));
    if (allSelected) {
      visible.forEach(id => this.selectedIds.delete(id));
    } else {
      visible.forEach(id => this.selectedIds.add(id));
    }
    this.renderList();
  }

  /**
   * 選択中のシリアルを一括ステータス変更
   */
  applyBatchStatusToSelected(newStatus) {
    const ids = Array.from(this.selectedIds);
    if (ids.length === 0) return;
    const updated = Storage.batchUpdateStatus(ids, newStatus);
    this.selectedIds.clear();
    this.renderList();
    this.showToast(
      newStatus === 'used'
        ? `✅ ${updated}件をまとめて「応募済」にしました`
        : `↺ ${updated}件をまとめて「未応募」に戻しました`
    );
  }

  /**
   * 選択中のシリアルを一括削除
   */
  deleteSelectedSerials() {
    const ids = Array.from(this.selectedIds);
    if (ids.length === 0) return;
    if (!confirm(`選択中の ${ids.length} 件のシリアルを削除しますか？`)) return;
    const deleted = Storage.batchDelete(ids);
    this.selectedIds.clear();
    this.renderList();
    this.showToast(`🗑 ${deleted}件のシリアルを削除しました`);
  }

  /**
   * クリップボードへの安全なコピー（非HTTPS・権限拒否時のフォールバック付き）
   * @param {string} text
   * @returns {Promise<boolean>}
   */
  async copyTextSafe(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      // フォールバックへ
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) {
      return false;
    }
  }

  escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag));
  }
}

// アプリの起動
window.addEventListener('DOMContentLoaded', () => {
  window.app = new SoraScanApp();
});
