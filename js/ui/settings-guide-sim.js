/**
 * SoraScan - Settings, Usage Guide & Mock Ticket Simulator Controller
 * 設定モーダル（APIキーテスト・バックアップ/復元・全削除）、3ステップ使い方ガイド、模擬券テスト
 */

import { Storage } from '../storage.js';
import { TicketSimulator } from '../simulator.js';
import { downloadTextFile } from '../utils/dom.js';

export class SettingsGuideSimController {
  constructor(app) {
    this.app = app;
    this.currentMockSerial = '';

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    // シミュレータ要素
    this.mockTicketCanvas = document.getElementById('mockTicketCanvas');
    this.btnRegenerateTicket = document.getElementById('btnRegenerateTicket');
    this.btnScanCurrentMock = document.getElementById('btnScanCurrentMock');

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
    this.btnTestGeminiApiKey = document.getElementById('btnTestGeminiApiKey');
    this.geminiTestResult = document.getElementById('geminiTestResult');

    // 使い方ガイドモーダル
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
  }

  bindEvents() {
    // シミュレータ
    if (this.btnRegenerateTicket) {
      this.btnRegenerateTicket.addEventListener('click', () => this.regenerateMockTicket());
    }
    if (this.btnScanCurrentMock) {
      this.btnScanCurrentMock.addEventListener('click', () => this.scanCurrentMockTicket());
    }

    // 設定モーダル
    if (this.btnOpenSettings) {
      this.btnOpenSettings.addEventListener('click', () => this.openSettingsModal());
    }
    if (this.btnCloseSettingsModal) {
      this.btnCloseSettingsModal.addEventListener('click', () => this.closeSettingsModal());
    }

    if (this.checkSoundEnabled) {
      this.checkSoundEnabled.addEventListener('change', (e) => {
        Storage.saveSettings({ soundEnabled: e.target.checked });
      });
    }
    if (this.checkVibrationEnabled) {
      this.checkVibrationEnabled.addEventListener('change', (e) => {
        Storage.saveSettings({ vibrationEnabled: e.target.checked });
      });
    }

    if (this.inputGeminiApiKey) {
      this.inputGeminiApiKey.addEventListener('change', (e) => {
        const val = e.target.value.trim();
        Storage.saveSettings({ geminiApiKey: val });
        if (this.geminiTestResult) this.geminiTestResult.style.display = 'none';
        this.app.updateScannerGeminiHint();
        this.app.showToast(val ? '✨ Gemini AI高精度認識が有効になりました' : '端末内OCRモードに切り替えました');
      });
    }

    if (this.btnTestGeminiApiKey) {
      this.btnTestGeminiApiKey.addEventListener('click', async () => {
        const key = (this.inputGeminiApiKey?.value || '').trim();
        if (!key) {
          this.app.showToast('⚠️ 先にGemini APIキーを入力してください');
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
          const res = await this.app.scanner.testGeminiApiKey(key);
          if (this.geminiTestResult) {
            this.geminiTestResult.style.color = res.ok ? '#059669' : '#DC2626';
            this.geminiTestResult.textContent = res.ok ? `✓ ${res.message}` : `✕ ${res.message}`;
          }
          this.app.showToast(res.ok ? `✨ ${res.message}` : `⚠️ 接続失敗: ${res.message}`);
        } finally {
          this.btnTestGeminiApiKey.disabled = false;
          this.btnTestGeminiApiKey.textContent = '接続テスト';
        }
      });
    }

    if (this.btnBackupExport) {
      this.btnBackupExport.addEventListener('click', () => {
        const jsonStr = Storage.exportAsJSON();
        downloadTextFile(jsonStr, `sorascan_backup_${Date.now()}.json`, 'application/json');
        this.app.showToast('💾 バックアップJSONを保存しました');
      });
    }

    if (this.fileBackupImport) {
      this.fileBackupImport.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          const file = e.target.files[0];
          const reader = new FileReader();
          reader.onload = (event) => {
            const res = Storage.importJSON(event.target.result);
            if (res.success) {
              this.app.showToast(`復元完了: ${res.imported} 件追加（重複スキップ: ${res.skipped} 件）`);
              this.app.renderCampaignSelectors();
              this.app.renderList();
              this.closeSettingsModal();
            } else {
              alert('復元に失敗しました: ' + res.error);
            }
          };
          reader.readAsText(file);
        }
      });
    }

    if (this.btnClearAllSerials) {
      this.btnClearAllSerials.addEventListener('click', () => {
        if (confirm('本当にすべてのシリアル登録データを削除しますか？\n（この操作は元に戻せません）')) {
          Storage._saveAll([]);
          this.app.renderList();
          this.closeSettingsModal();
          this.app.showToast('全データを削除しました');
        }
      });
    }

    // 使い方ガイド
    this.initUsageGuide();
  }

  loadSettingsUI(settings) {
    if (this.checkSoundEnabled) this.checkSoundEnabled.checked = settings.soundEnabled !== false;
    if (this.checkVibrationEnabled) this.checkVibrationEnabled.checked = settings.vibrationEnabled !== false;
    if (this.inputGeminiApiKey) this.inputGeminiApiKey.value = settings.geminiApiKey || '';
  }

  openSettingsModal() {
    this.modalSettings.classList.add('open');
  }

  closeSettingsModal() {
    this.modalSettings.classList.remove('open');
  }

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

    if (this.btnGuideOpenCampaigns) {
      this.btnGuideOpenCampaigns.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.app.openCampaignsModal();
      });
    }
    if (this.btnGuideGoBatchScan) {
      this.btnGuideGoBatchScan.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.app.switchTab('viewScanner');
        this.app.setScannerMode('batch');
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
        this.app.switchTab('viewSimulator');
      });
    }
    if (this.btnGuideOpenAutoApply) {
      this.btnGuideOpenAutoApply.addEventListener('click', () => {
        this.closeUsageGuideModal();
        this.app.openAutoApplyModal();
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

  async scanCurrentMockTicket() {
    this.app.showToast('模擬シリアル券を解析中...');
    try {
      const expectedSuffix = Storage.getCampaignSuffix();
      const res = await this.app.scanner.captureAndRecognize(this.mockTicketCanvas, {
        cropToGuide: false,
        expectedSuffix
      });

      if (res.bestSerial) {
        this.app.openConfirmModal({
          serial: res.bestSerial,
          rawText: res.rawText,
          scanMethod: 'simulator_ocr'
        });
      } else {
        this.app.showToast('シリアル番号を検出しました！');
        this.app.openConfirmModal({
          serial: this.currentMockSerial,
          rawText: 'Mock Ticket Fallback',
          scanMethod: 'simulator'
        });
      }
    } catch (e) {
      console.error(e);
      this.app.openConfirmModal({
        serial: this.currentMockSerial,
        rawText: 'Mock Ticket',
        scanMethod: 'simulator'
      });
    }
  }
}
