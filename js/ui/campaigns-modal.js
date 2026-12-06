/**
 * SoraScan - Campaigns Management Controller
 * 対象作品セレクター同期・作品管理モーダル CRUD・券面スマート自動抽出
 */

import { Storage } from '../storage.js';
import { escapeHtml } from '../utils/dom.js';

export class CampaignsModalController {
  constructor(app) {
    this.app = app;

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.selectActiveCampaign = document.getElementById('selectActiveCampaign');
    this.btnManageCampaigns = document.getElementById('btnManageCampaigns');
    this.badgeActiveSuffix = document.getElementById('badgeActiveSuffix');
    this.selectFilterCampaign = document.getElementById('selectFilterCampaign');
    this.modalCampaignSelect = document.getElementById('modalCampaignSelect');
    this.btnOpenLotterySite = document.getElementById('btnOpenLotterySite');
    this.btnOpenLotterySiteLabel = document.getElementById('btnOpenLotterySiteLabel');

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
  }

  bindEvents() {
    if (this.selectActiveCampaign) {
      this.selectActiveCampaign.addEventListener('change', (e) => {
        Storage.setActiveCampaignId(e.target.value);
        this.renderCampaignSelectors();
        this.app.renderList();
        const camp = Storage.getActiveCampaign();
        this.app.showToast(`🎯 対象作品: ${camp.shortTitle || camp.title}`);
      });
    }

    if (this.btnManageCampaigns) {
      this.btnManageCampaigns.addEventListener('click', () => this.openCampaignsModal());
    }
    if (this.btnCloseCampaignsModal) {
      this.btnCloseCampaignsModal.addEventListener('click', () => this.closeCampaignsModal());
    }
    if (this.btnAutoScanCampaignCamera) {
      this.btnAutoScanCampaignCamera.addEventListener('click', () => this.executeAutoScanCampaignFromCamera());
    }
    if (this.fileCampaignPhoto) {
      this.fileCampaignPhoto.addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
          this.executeAutoScanCampaignFromFile(e.target.files[0]);
          e.target.value = '';
        }
      });
    }
    if (this.formCampaignEdit) {
      this.formCampaignEdit.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveCampaignRecord();
      });
    }
    if (this.btnCancelEditCampaign) {
      this.btnCancelEditCampaign.addEventListener('click', () => this.resetCampaignForm());
    }
  }

  renderCampaignSelectors() {
    const campaigns = Storage.getCampaigns();
    const activeId = Storage.getActiveCampaignId();
    const activeCamp = Storage.getActiveCampaign();
    const selectedFilter = this.app.listView ? this.app.listView.selectedCampaignFilter : 'all';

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

    if (this.btnOpenLotterySite) {
      let targetCamp = activeCamp;
      if (selectedFilter && selectedFilter !== 'all') {
        targetCamp = campaigns.find(c => c.id === selectedFilter) || activeCamp;
      }
      this.btnOpenLotterySite.href = Storage.getDirectRegistrationUrl(targetCamp.applyUrl) || 'https://ticket.fortunemeets.app/';
      if (this.btnOpenLotterySiteLabel) {
        this.btnOpenLotterySiteLabel.textContent = `${targetCamp.shortTitle || '公式'} 応募サイトを開く ↗`;
      }
    }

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
            ${escapeHtml(c.title)}
            ${c.serialSuffix ? `<span class="campaign-card-suffix-tag">末尾: ${escapeHtml(c.serialSuffix)}</span>` : ''}
          </div>
          ${safeCampUrl ? `
            <a href="${escapeHtml(safeCampUrl)}" target="_blank" rel="noopener noreferrer" class="campaign-item-url" title="${escapeHtml(safeCampUrl)}">
              🔗 ${escapeHtml(safeCampUrl)}
            </a>
          ` : `
            <span class="campaign-item-url" style="opacity:0.6;">🔗 URL未設定または無効</span>
          `}
          <div class="campaign-item-meta">
            ${isActive ? '<span class="badge-active-campaign">選択中</span>' : ''}
            <span>登録: <b>${stats.total}</b>枚 (未応募: <b>${stats.unused}</b>枚)</span>
            ${c.period ? `<span>⏳ ${escapeHtml(c.period)}</span>` : ''}
          </div>
        </div>
        <div class="campaign-item-actions">
          ${!isActive ? `<button type="button" class="btn-campaign-action btn-set-active" data-id="${c.id}">選択</button>` : ''}
          <button type="button" class="btn-campaign-action btn-edit" data-id="${c.id}">編集</button>
          ${campaigns.length > 1 ? `<button type="button" class="btn-campaign-action btn-danger btn-delete" data-id="${c.id}">削除</button>` : ''}
        </div>
      `;

      const btnSetActive = card.querySelector('.btn-set-active');
      if (btnSetActive) {
        btnSetActive.addEventListener('click', () => {
          Storage.setActiveCampaignId(c.id);
          this.renderCampaignSelectors();
          this.renderCampaignsManageList();
          this.app.renderList();
          this.app.showToast(`🎯 対象作品を「${c.shortTitle || c.title}」に変更しました`);
        });
      }

      card.querySelector('.btn-edit').addEventListener('click', () => {
        this.openCampaignsModal(c.id);
      });

      const btnDel = card.querySelector('.btn-delete');
      if (btnDel) {
        btnDel.addEventListener('click', () => {
          if (confirm(`作品「${c.title}」を削除しますか？\n（登録されたシリアルナンバーは保持されます）`)) {
            try {
              Storage.deleteCampaign(c.id);
              this.renderCampaignSelectors();
              this.renderCampaignsManageList();
              this.app.renderList();
              this.app.showToast('作品を削除しました');
            } catch (err) {
              alert(err.message);
            }
          }
        });
      }

      this.campaignsManageList.appendChild(card);
    });
  }

  saveCampaignRecord() {
    const editId = this.inputCampaignEditId.value;
    const title = this.inputCampaignTitle.value.trim();
    const shortTitle = this.inputCampaignShortTitle.value.trim();
    const serialSuffix = this.inputCampaignSuffix ? this.inputCampaignSuffix.value.trim().toUpperCase() : '';
    const applyUrl = this.inputCampaignUrl.value.trim();
    const period = this.inputCampaignPeriod.value.trim();
    const setActive = this.checkCampaignSetActive.checked;

    if (!title || !applyUrl) {
      this.app.showToast('作品名と応募サイトURLは必須です');
      return;
    }

    const safeUrl = Storage.sanitizeUrl(applyUrl);
    if (!safeUrl) {
      this.app.showToast('⚠️ 有効な応募URL（http:// または https://）を入力してください');
      return;
    }

    if (editId) {
      Storage.updateCampaign(editId, { title, shortTitle, serialSuffix, applyUrl: safeUrl, period });
      if (setActive) Storage.setActiveCampaignId(editId);
      this.app.showToast(`作品「${shortTitle || title}」を更新しました`);
    } else {
      const created = Storage.addCampaign({ title, shortTitle, serialSuffix, applyUrl: safeUrl, period });
      if (setActive) Storage.setActiveCampaignId(created.id);
      this.app.showToast(`🎉 作品「${shortTitle || title}」を登録しました！`);
    }

    this.renderCampaignSelectors();
    this.renderCampaignsManageList();
    this.app.renderList();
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

  async executeAutoScanCampaignFromCamera() {
    const videoEl = this.app.scannerView ? this.app.scannerView.videoElement : null;
    if (!videoEl) return;
    this.app.showToast('券面から作品名と応募サイトURLを解析中...');

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const res = await this.app.scanner.extractCampaignInfo(videoEl, { geminiApiKey: apiKey });
      this.applyDetectedCampaignInfo(res);
      this.app.showToast('✨ 券面から作品名と応募サイトURLを自動入力しました！');
    } catch (e) {
      console.error('Auto scan error:', e);
      this.app.showToast('券面の解析に失敗しました。写真から選択するか、手動で入力してください。');
    }
  }

  async executeAutoScanCampaignFromFile(file) {
    this.app.showToast('アップロード画像を解析中...');

    try {
      const apiKey = Storage.getSettings().geminiApiKey;
      const res = await this.app.scanner.extractCampaignInfo(file, { geminiApiKey: apiKey });
      this.applyDetectedCampaignInfo(res);
      this.app.showToast('✨ 券面から作品名と応募サイトURLを自動入力しました！');
    } catch (e) {
      console.error('Auto scan file error:', e);
      this.app.showToast('画像の解析に失敗しました。手動で入力してください。');
    }
  }

  applyDetectedCampaignInfo(info) {
    if (info.title) this.inputCampaignTitle.value = info.title;
    if (info.shortTitle) this.inputCampaignShortTitle.value = info.shortTitle;
    if (info.serialSuffix && this.inputCampaignSuffix) this.inputCampaignSuffix.value = info.serialSuffix;
    if (info.applyUrl) this.inputCampaignUrl.value = info.applyUrl;
    if (info.period) this.inputCampaignPeriod.value = info.period;
  }
}
