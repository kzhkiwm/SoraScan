/**
 * SoraScan - Confirm & Edit Modal Controller
 * スキャン結果の確認・重複検証・1文字ピンポイント反転修正・保存
 */

import { Storage } from '../storage.js';

export class ConfirmModalController {
  constructor(app) {
    this.app = app;
    this.pendingRecord = null;

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.modalConfirm = document.getElementById('modalConfirm');
    this.modalConfirmTitleText = document.getElementById('modalConfirmTitleText');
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
  }

  bindEvents() {
    if (this.btnModalAddCampaign) {
      this.btnModalAddCampaign.addEventListener('click', () => this.app.openCampaignsModal());
    }

    document.querySelectorAll('.char-helper-row .helper-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const from = btn.dataset.replaceFrom;
        const to = btn.dataset.replaceTo;
        let current = this.modalSerialInput.value;
        if (current.includes(from)) {
          current = current.split(from).join(to);
          this.modalSerialInput.value = current;
          this.validateModalDuplicate();
          this.app.showToast(`すべての「${from}」を「${to}」に置換しました`);
        } else {
          this.app.showToast(`「${from}」は見つかりませんでした`);
        }
      });
    });

    if (this.modalSerialInput) {
      this.modalSerialInput.addEventListener('input', () => this.validateModalDuplicate());
    }
    if (this.modalCampaignSelect) {
      this.modalCampaignSelect.addEventListener('change', () => this.validateModalDuplicate());
    }
    if (this.btnModalSave) {
      this.btnModalSave.addEventListener('click', () => this.saveModalRecord(false));
    }
    if (this.btnModalSaveAndNext) {
      this.btnModalSaveAndNext.addEventListener('click', () => this.saveModalRecord(true));
    }
    if (this.btnCloseConfirmModal) {
      this.btnCloseConfirmModal.addEventListener('click', () => this.closeConfirmModal());
    }
  }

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

  validateModalDuplicate() {
    const rawVal = this.modalSerialInput.value;
    const clean = Storage.normalizeSerial(rawVal);
    const existing = Storage.checkDuplicate(clean, this.pendingRecord?.id);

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
              this.app.showToast(`末尾を「${expectedSuffix}」に修正しました`);
            }, { once: true });
          }
        }
      } else {
        this.modalSuffixFeedback.style.display = 'none';
      }
    }

    this.renderCharPicker(clean);
  }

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
          this.app.showToast(`🎯 ${idx + 1}文字目を「${ch}」→「${target}」に反転しました`);
        });
      }

      grid.appendChild(chip);
    });
  }

  saveModalRecord(andNext = false) {
    const rawVal = this.modalSerialInput.value.trim();
    if (!rawVal) {
      this.app.showToast('シリアル番号を入力してください');
      return;
    }

    const clean = Storage.normalizeSerial(rawVal);
    const type = this.modalTypeSelect ? this.modalTypeSelect.value : (this.pendingRecord?.type || '');
    const campaignId = this.modalCampaignSelect ? this.modalCampaignSelect.value : Storage.getActiveCampaignId();
    const campaigns = Storage.getCampaigns();
    const targetCamp = campaigns.find(c => c.id === campaignId) || Storage.getActiveCampaign();
    const note = this.modalNoteInput.value;

    if (this.pendingRecord && this.pendingRecord.id) {
      Storage.update(this.pendingRecord.id, {
        serial: clean,
        type,
        campaignId: targetCamp.id,
        campaignTitle: targetCamp.title,
        singleTitle: targetCamp.title,
        applyUrl: targetCamp.applyUrl,
        note
      });
      this.app.showToast('シリアル情報を更新しました');
    } else {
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
      this.app.showToast(`🎉 ${Storage.formatSerialForDisplay(clean)} を登録しました！`);
    }

    this.closeConfirmModal();
    this.app.renderList();

    if (!andNext) {
      this.app.switchTab('viewList');
    }
  }
}
