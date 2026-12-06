/**
 * SoraScan - Main Application Shell & Controller Orchestrator
 * 日向坂46シリアルナンバー自動抽出・登録管理
 */

import { Storage } from './storage.js';
import { ScannerEngine } from './scanner.js';
import {
  escapeHtml,
  copyTextSafe,
  showToast as renderToast,
  bindModalClosers
} from './utils/dom.js';
import { ListViewController } from './ui/list-view.js';
import { ConfirmModalController } from './ui/confirm-modal.js';
import { CampaignsModalController } from './ui/campaigns-modal.js';
import { ScannerViewController } from './ui/scanner-view.js';
import { BatchImportModalController } from './ui/batch-import-modal.js';
import { AutoApplyModalController } from './ui/auto-apply-modal.js';
import { SettingsGuideSimController } from './ui/settings-guide-sim.js';

class SoraScanApp {
  constructor() {
    this.currentTab = 'viewList';

    this.initShellElements();
    this.initControllers();
    this.initScanner();
    this.bindShellEvents();
    this.initPWA();
    this.loadInitialData();
  }

  initShellElements() {
    this.views = {
      viewScanner: document.getElementById('viewScanner'),
      viewList: document.getElementById('viewList'),
      viewSimulator: document.getElementById('viewSimulator')
    };
    this.navItems = document.querySelectorAll('.bottom-nav .nav-item');
    this.toastContainer = document.getElementById('toastContainer');
  }

  initControllers() {
    this.listView = new ListViewController(this);
    this.confirmModal = new ConfirmModalController(this);
    this.campaignsModal = new CampaignsModalController(this);
    this.scannerView = new ScannerViewController(this);
    this.batchImportModal = new BatchImportModalController(this);
    this.autoApplyModal = new AutoApplyModalController(this);
    this.settingsGuideSim = new SettingsGuideSimController(this);
  }

  initScanner() {
    this.scanner = new ScannerEngine({
      videoElement: this.scannerView.videoElement,
      cropOverlayElement: this.scannerView.cropTargetBox,
      onQRDetected: (result) => this.scannerView.handleQRResult(result),
      onStatusChange: (statusInfo) => this.scannerView.updateScannerStatus(statusInfo)
    });
  }

  bindShellEvents() {
    this.navItems.forEach(item => {
      item.addEventListener('click', () => {
        const targetTab = item.dataset.tab;
        this.switchTab(targetTab);
      });
    });

    bindModalClosers([
      { el: this.confirmModal.modalConfirm, close: () => this.confirmModal.closeConfirmModal() },
      { el: this.settingsGuideSim.modalSettings, close: () => this.settingsGuideSim.closeSettingsModal() },
      { el: this.campaignsModal.modalCampaigns, close: () => this.campaignsModal.closeCampaignsModal() },
      { el: this.autoApplyModal.modalAutoApply, close: () => this.autoApplyModal.closeAutoApplyModal() },
      { el: this.settingsGuideSim.modalUsageGuide, close: () => this.settingsGuideSim.closeUsageGuideModal() },
      {
        el: this.batchImportModal.modalBatchImport,
        close: () => {
          if (this.batchImportModal.isLoading()) return;
          this.batchImportModal.closeBatchImportModal();
        }
      }
    ]);
  }

  initPWA() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js')
        .then(reg => console.log('ServiceWorker registered:', reg.scope))
        .catch(err => console.log('ServiceWorker registration skipped:', err));
    }
  }

  async loadInitialData() {
    const settings = Storage.getSettings();
    if (this.scannerView.checkContinuous) {
      this.scannerView.checkContinuous.checked = !!settings.continuousScan;
    }
    this.settingsGuideSim.loadSettingsUI(settings);

    this.renderCampaignSelectors();
    this.renderList();
    this.settingsGuideSim.regenerateMockTicket();
  }

  /**
   * 画面タブの切り替え
   */
  switchTab(tabId) {
    if (this.currentTab === tabId) return;

    Object.keys(this.views).forEach(k => {
      this.views[k].classList.toggle('active', k === tabId);
    });

    this.navItems.forEach(item => {
      item.classList.toggle('active', item.dataset.tab === tabId);
    });

    this.currentTab = tabId;

    if (tabId === 'viewScanner') {
      this.scannerView.updateScannerGeminiHint();
      this.scannerView.renderScannerBatchTray();
      this.scanner.startCamera();
    } else {
      this.scanner.stopCamera();
    }

    if (tabId === 'viewList') {
      this.renderList();
    }
  }

  // ---- コントローラー間ファサードメソッド ----

  renderList() {
    this.listView.renderList();
  }

  renderCampaignSelectors() {
    this.campaignsModal.renderCampaignSelectors();
  }

  openConfirmModal(data) {
    this.confirmModal.openConfirmModal(data);
  }

  openCampaignsModal(editId = null) {
    this.campaignsModal.openCampaignsModal(editId);
  }

  openBatchImportModal() {
    this.batchImportModal.openBatchImportModal();
  }

  openAutoApplyModal(targetCampaignId = null) {
    this.autoApplyModal.openAutoApplyModal(targetCampaignId);
  }

  openSettingsModal() {
    this.settingsGuideSim.openSettingsModal();
  }

  openUsageGuideModal(initialPanelId = 'guidePanelStep1') {
    this.settingsGuideSim.openUsageGuideModal(initialPanelId);
  }

  setScannerMode(mode) {
    this.scannerView.setScannerMode(mode);
  }

  updateScannerGeminiHint() {
    this.scannerView.updateScannerGeminiHint();
  }

  showToast(message) {
    renderToast(this.toastContainer, message);
  }

  async copyTextSafe(text) {
    return copyTextSafe(text);
  }

  escapeHtml(str) {
    return escapeHtml(str);
  }
}

// アプリの起動
window.addEventListener('DOMContentLoaded', () => {
  window.app = new SoraScanApp();
});
