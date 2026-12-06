/**
 * SoraScan - Serials List View Controller
 * シリアル一覧・検索/フィルタ・複数選択・一括操作・CSV/テキスト出力
 */

import { Storage } from '../storage.js';
import { escapeHtml, copyTextSafe, downloadTextFile } from '../utils/dom.js';

export class ListViewController {
  constructor(app) {
    this.app = app;
    this.activeFilter = 'all';
    this.selectedCampaignFilter = 'all';
    this.searchQuery = '';
    this.selectMode = false;
    this.selectedIds = new Set();
    this.visibleSerialIds = [];

    this.initElements();
    this.bindEvents();
  }

  initElements() {
    this.navBadgeCount = document.getElementById('navBadgeCount');
    this.statTotal = document.getElementById('statTotal');
    this.statUnused = document.getElementById('statUnused');
    this.statUsed = document.getElementById('statUsed');
    this.serialListContainer = document.getElementById('serialListContainer');
    this.emptyState = document.getElementById('emptyState');
    this.searchInput = document.getElementById('searchInput');
    this.filterPills = document.querySelectorAll('.filter-pills .pill-btn');
    this.selectFilterCampaign = document.getElementById('selectFilterCampaign');
    this.btnCopyUnused = document.getElementById('btnCopyUnused');
    this.btnExportCSV = document.getElementById('btnExportCSV');
    this.btnEmptyGoScan = document.getElementById('btnEmptyGoScan');

    // 複数選択 UI
    this.btnToggleSelectMode = document.getElementById('btnToggleSelectMode');
    this.selectionActionBar = document.getElementById('selectionActionBar');
    this.selectionCountLabel = document.getElementById('selectionCountLabel');
    this.btnSelectAllVisible = document.getElementById('btnSelectAllVisible');
    this.btnBatchMarkUsed = document.getElementById('btnBatchMarkUsed');
    this.btnBatchMarkUnused = document.getElementById('btnBatchMarkUnused');
    this.btnBatchDeleteSelected = document.getElementById('btnBatchDeleteSelected');
    this.btnExitSelectMode = document.getElementById('btnExitSelectMode');
  }

  bindEvents() {
    if (this.selectFilterCampaign) {
      this.selectFilterCampaign.addEventListener('change', (e) => {
        this.selectedCampaignFilter = e.target.value;
        this.app.renderCampaignSelectors();
        this.renderList();
      });
    }

    if (this.btnEmptyGoScan) {
      this.btnEmptyGoScan.addEventListener('click', () => this.app.switchTab('viewScanner'));
    }

    if (this.searchInput) {
      this.searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value.trim().toLowerCase();
        this.renderList();
      });
    }

    this.filterPills.forEach(pill => {
      pill.addEventListener('click', () => {
        this.filterPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.activeFilter = pill.dataset.filter;
        this.renderList();
      });
    });

    if (this.btnCopyUnused) {
      this.btnCopyUnused.addEventListener('click', async () => {
        const text = Storage.exportAsText('unused', this.selectedCampaignFilter);
        if (!text) {
          this.app.showToast('コピー可能な未応募シリアルがありません');
          return;
        }
        const copied = await copyTextSafe(text);
        if (copied) {
          const count = text.split('\n').length;
          const activeCamp = Storage.getActiveCampaign();
          const campLabel = this.selectedCampaignFilter === 'all' ? '全体' : (activeCamp.shortTitle || activeCamp.title);
          this.app.showToast(`📋 [${campLabel}] 未応募シリアル ${count} 件を一括コピーしました！`);
        } else {
          this.app.showToast('⚠️ クリップボードへのコピーに失敗しました');
        }
      });
    }

    if (this.btnExportCSV) {
      this.btnExportCSV.addEventListener('click', () => {
        const csv = Storage.exportAsCSV(this.selectedCampaignFilter);
        const nowStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        downloadTextFile(csv, `hinata46_serials_${nowStr}.csv`, 'text/csv;charset=utf-8;');
        this.app.showToast('📥 CSVファイルをダウンロードしました');
      });
    }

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
  }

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

    if (this.activeFilter !== 'all') {
      allItems = allItems.filter(item => item.status === this.activeFilter);
    }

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
            ${campTitle ? `<span style="background:var(--sky-blue-soft); color:var(--sky-blue-text); font-size:0.7rem; font-weight:700; padding:2px 6px; border-radius:4px;">${escapeHtml(campTitle)}</span>` : ''}
            ${item.type ? `<span class="type-tag">${escapeHtml(item.type)}</span>` : ''}
            <span class="status-badge ${isUsed ? 'used' : 'unused'}">${isUsed ? '応募済' : '未応募'}</span>
            <span>${new Date(item.createdAt).toLocaleDateString('ja-JP')}</span>
            ${item.note ? `<span>💬 ${escapeHtml(item.note)}</span>` : ''}
          </div>
        </div>
        <div class="serial-card-actions">
          ${safeApplyUrl ? `
            <button class="btn-card-visit" title="シリアルをコピーして応募サイトを開く" data-serial="${item.serial}" data-url="${escapeHtml(safeApplyUrl)}">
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

      card.querySelector('.btn-card-edit').addEventListener('click', (e) => {
        e.stopPropagation();
        this.app.openConfirmModal(item);
      });

      const btnVisit = card.querySelector('.btn-card-visit');
      if (btnVisit) {
        btnVisit.addEventListener('click', (e) => {
          e.stopPropagation();
          const targetUrl = Storage.getDirectRegistrationUrl(item.applyUrl);
          if (!targetUrl) {
            this.app.showToast('⚠️ 登録されている応募URLが無効または安全ではありません');
            return;
          }
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
          copyTextSafe(item.serial).then((copied) => {
            if (copied) {
              this.app.showToast(`📋 ${formattedSerial} をコピーし、公式応募サイトを開きました`);
            } else {
              this.app.showToast('🌐 公式応募サイトを開きました（コピーは手動で行ってください）');
            }
          });
        });
      }

      card.querySelector('.btn-card-copy').addEventListener('click', () => {
        copyTextSafe(item.serial).then((copied) => {
          if (copied) {
            this.app.showToast(`📋 ${formattedSerial} をコピーしました！`);
          } else {
            this.app.showToast('⚠️ クリップボードへのコピーに失敗しました');
          }
        });
      });

      card.querySelector('.btn-card-status').addEventListener('click', () => {
        const newStatus = item.status === 'unused' ? 'used' : 'unused';
        Storage.update(item.id, { status: newStatus });
        this.renderList();
        this.app.showToast(newStatus === 'used' ? '✅ 応募済みに変更しました' : '未応募に戻しました');
      });

      card.querySelector('.btn-card-delete').addEventListener('click', () => {
        if (confirm(`シリアル ${formattedSerial} を削除しますか？`)) {
          Storage.remove(item.id);
          this.renderList();
          this.app.showToast('削除しました');
        }
      });

      this.serialListContainer.appendChild(card);
    });
  }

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

  applyBatchStatusToSelected(newStatus) {
    const ids = Array.from(this.selectedIds);
    if (ids.length === 0) return;
    const updated = Storage.batchUpdateStatus(ids, newStatus);
    this.selectedIds.clear();
    this.renderList();
    this.app.showToast(
      newStatus === 'used'
        ? `✅ ${updated}件をまとめて「応募済」にしました`
        : `↺ ${updated}件をまとめて「未応募」に戻しました`
    );
  }

  deleteSelectedSerials() {
    const ids = Array.from(this.selectedIds);
    if (ids.length === 0) return;
    if (!confirm(`選択中の ${ids.length} 件のシリアルを削除しますか？`)) return;
    const deleted = Storage.batchDelete(ids);
    this.selectedIds.clear();
    this.renderList();
    this.app.showToast(`🗑 ${deleted}件のシリアルを削除しました`);
  }
}
