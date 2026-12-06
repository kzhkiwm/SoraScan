/**
 * SoraScan - Auto-Apply Assistant & Sequencer Controller
 * ブックマークレット生成（超軽量/フル）・応募済同期・連続応募シーケンサー
 */

import { Storage } from '../storage.js';
import { BookmarkletEngine } from '../bookmarklet.js';
import { escapeHtml, copyTextSafe } from '../utils/dom.js';

export class AutoApplyModalController {
  constructor(app) {
    this.app = app;
    this.sequencer = {
      active: false,
      campaignId: null,
      queue: [],
      currentIndex: 0,
      total: 0,
      currentRecord: null,
      waitingFocusReturn: false
    };

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.btnOpenAutoApplyModal = document.getElementById('btnOpenAutoApplyModal');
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

    // シーケンサー UI
    this.sequencerStatusCard = document.getElementById('sequencerStatusCard');
    this.seqPulseDot = document.getElementById('seqPulseDot');
    this.seqStatusLabel = document.getElementById('seqStatusLabel');
    this.seqCurrentCodeDisplay = document.getElementById('seqCurrentCodeDisplay');
    this.seqProgressFill = document.getElementById('seqProgressFill');
    this.seqMetaInfo = document.getElementById('seqMetaInfo');
    this.btnStartSequencer = document.getElementById('btnStartSequencer');
    this.seqActiveControls = document.getElementById('seqActiveControls');
    this.btnSeqSkipCurrent = document.getElementById('btnSeqSkipCurrent');
    this.btnStopSequencer = document.getElementById('btnStopSequencer');
  }

  bindEvents() {
    if (this.btnOpenAutoApplyModal) {
      this.btnOpenAutoApplyModal.addEventListener('click', () => this.openAutoApplyModal());
    }
    if (this.btnCloseAutoApplyModal) {
      this.btnCloseAutoApplyModal.addEventListener('click', () => this.closeAutoApplyModal());
    }
    if (this.selectAutoApplyCampaign) {
      this.selectAutoApplyCampaign.addEventListener('change', () => this.updateAutoApplyView());
    }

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

    if (this.btnCopyTinyBookmarklet) {
      this.btnCopyTinyBookmarklet.addEventListener('click', () => this.copyTinyBookmarkletCode());
    }
    if (this.btnCopyBookmarklet) {
      this.btnCopyBookmarklet.addEventListener('click', () => this.copyBookmarkletCode());
    }

    if (this.btnSyncFromClipboard) {
      this.btnSyncFromClipboard.addEventListener('click', async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            this.textAppliedSerialsSync.value = text;
            this.app.showToast('📋 クリップボードからシリアルを貼り付けました');
          } else {
            this.app.showToast('クリップボードが空です');
          }
        } catch (e) {
          this.app.showToast('⚠️ クリップボードの読み取りが許可されていません。手動で貼り付けてください');
        }
      });
    }

    if (this.btnApplySyncSerials) {
      this.btnApplySyncSerials.addEventListener('click', () => this.applySyncSerials());
    }

    if (this.btnStartSequencer) {
      this.btnStartSequencer.addEventListener('click', () => this.startSequencer());
    }
    if (this.btnSeqSkipCurrent) {
      this.btnSeqSkipCurrent.addEventListener('click', () => this.skipSequencerStep());
    }
    if (this.btnStopSequencer) {
      this.btnStopSequencer.addEventListener('click', () => this.stopSequencer());
    }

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

  openAutoApplyModal(targetCampaignId = null) {
    const campaigns = Storage.getCampaigns();
    const activeCampId = targetCampaignId || Storage.getActiveCampaignId();

    this.selectAutoApplyCampaign.innerHTML = campaigns.map(c => `
      <option value="${c.id}" ${c.id === activeCampId ? 'selected' : ''}>
        ${escapeHtml(c.shortTitle || c.title)}
      </option>
    `).join('');

    this.updateAutoApplyView();
    this.modalAutoApply.classList.add('open');
  }

  closeAutoApplyModal() {
    this.modalAutoApply.classList.remove('open');
  }

  updateAutoApplyView() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    this.autoApplyUnusedCount.textContent = `${unusedList.length} 件`;

    const safeUrl = Storage.getDirectRegistrationUrl(camp.applyUrl);
    if (this.btnOpenRealSiteFromModal) {
      this.btnOpenRealSiteFromModal.href = safeUrl || 'https://ticket.fortunemeets.app/';
    }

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

  copyTinyBookmarkletCode() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    if (unusedList.length === 0) {
      this.app.showToast(`⚠️ 「${camp.shortTitle || camp.title}」には未応募のシリアルがありません`);
      return;
    }

    const count = Math.min(unusedList.length, 10);
    const targetSerials = unusedList.slice(0, count).map(s => (typeof s === 'string' ? s : s.serial).trim().toUpperCase());
    const code = BookmarkletEngine.generateTinyCode(unusedList, camp);

    if (this.textAppliedSerialsSync) {
      const currentVal = this.textAppliedSerialsSync.value.trim();
      const currentList = currentVal ? currentVal.split(/\s+/).filter(Boolean) : [];
      const combined = [...currentList];
      targetSerials.forEach(s => {
        if (!combined.includes(s)) combined.push(s);
      });
      this.textAppliedSerialsSync.value = combined.join('\n');
    }

    copyTextSafe(code).then((copied) => {
      if (copied) {
        this.app.showToast(`⚡ 【超軽量版】${count}件コードをコピー＆反映領域に追加しました！応募後に下の「応募済に更新」を押してください`);
      } else {
        prompt('以下のブックマークレットコードをコピーしてください:', code);
      }
    });
  }

  copyBookmarkletCode() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    if (unusedList.length === 0) {
      this.app.showToast(`⚠️ 「${camp.shortTitle || camp.title}」には未応募のシリアルがありません`);
      return;
    }

    const code = BookmarkletEngine.generateCode(unusedList, camp);
    copyTextSafe(code).then((copied) => {
      if (copied) {
        this.app.showToast(`⚡ 未応募${unusedList.length}件を含むブックマークレットをコピーしました！`);
      } else {
        prompt('以下のブックマークレットコードをコピーしてください:', code);
      }
    });
  }

  applySyncSerials() {
    const text = this.textAppliedSerialsSync.value.trim();
    if (!text) {
      this.app.showToast('シリアルコードが入力されていません');
      return;
    }

    const extracted = text.match(/[A-Za-z0-9]{14}/g);
    if (!extracted || extracted.length === 0) {
      this.app.showToast('⚠️ 14桁のシリアルナンバーが見つかりませんでした');
      return;
    }

    const updatedCount = Storage.markSerialsAsUsedByCode(extracted);
    this.app.showToast(`🎉 ${updatedCount} 件のシリアルを「応募済」に更新しました！`);
    this.textAppliedSerialsSync.value = '';
    this.updateAutoApplyView();
    this.app.renderList();
  }

  startSequencer() {
    const campId = this.selectAutoApplyCampaign.value;
    const campaigns = Storage.getCampaigns();
    const camp = campaigns.find(c => c.id === campId) || Storage.getActiveCampaign();
    const unusedList = Storage.getUnused(campId);

    if (unusedList.length === 0) {
      this.app.showToast('⚠️ 未応募のシリアルがありません');
      return;
    }

    this.sequencer.active = true;
    this.sequencer.campaignId = campId;
    this.sequencer.queue = unusedList;
    this.sequencer.currentIndex = 0;
    this.sequencer.total = unusedList.length;

    this.btnStartSequencer.style.display = 'none';
    this.seqActiveControls.style.display = 'grid';

    this.advanceSequencerStep(0);

    const targetUrl = Storage.getDirectRegistrationUrl(camp.applyUrl) || './mock-apply.html';
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  }

  advanceSequencerStep(index) {
    if (index >= this.sequencer.queue.length) {
      this.completeSequencer();
      return;
    }

    const targetRecord = this.sequencer.queue[index];
    this.sequencer.currentIndex = index;
    this.sequencer.currentRecord = targetRecord;
    this.sequencer.waitingFocusReturn = true;

    copyTextSafe(targetRecord.serial);

    this.seqStatusLabel.textContent = `🚀 応募中 (${index + 1} / ${this.sequencer.total} 件目)`;
    this.seqCurrentCodeDisplay.textContent = Storage.formatSerialForDisplay(targetRecord.serial);
    const progressPercent = Math.round((index / this.sequencer.total) * 100);
    this.seqProgressFill.style.width = `${progressPercent}%`;
    this.seqMetaInfo.innerHTML = `📋 <b>${escapeHtml(targetRecord.serial)}</b> をコピーしました。<br>応募サイトで登録後、<b>この画面に戻ると自動で次へ進みます</b>。`;

    this.app.showToast(`📋 ${index + 1}件目 (${targetRecord.serial}) をコピーしました`);
  }

  handleSequencerFocusReturn() {
    if (!this.sequencer.active || !this.sequencer.waitingFocusReturn) return;
    this.sequencer.waitingFocusReturn = false;

    const prevRecord = this.sequencer.currentRecord;
    if (prevRecord) {
      Storage.update(prevRecord.id, { status: 'used' });
      this.app.renderList();
    }

    const nextIdx = this.sequencer.currentIndex + 1;
    if (nextIdx < this.sequencer.total) {
      setTimeout(() => {
        this.advanceSequencerStep(nextIdx);
        this.app.showToast('✅ 前のシリアルを応募済みに更新！次のシリアルをコピーしました');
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
      this.app.showToast('今のシリアルをスキップしました');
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
    this.app.showToast('⏹ シーケンサーを終了しました');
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
    this.app.renderList();
    this.app.showToast(`🎉 全${this.sequencer.total}件のシリアル応募フローが完了しました！`);
  }
}
