/**
 * SoraScan - Shared DOM & Browser Utilities
 * 共通の XSS エスケープ・クリップボード・トースト・ダウンロード・モーダル制御
 */

/**
 * XSS 対策の HTML エスケープ
 * @param {unknown} str
 * @returns {string}
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>'"]/g, (tag) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[tag] || tag));
}

/**
 * クリップボードへ安全にコピー（非 HTTPS / 古いモバイルブラウザ向けフォールバック付き）
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyTextSafe(text) {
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

/**
 * トースト通知を表示
 * @param {HTMLElement|null} container
 * @param {string} message
 * @param {number} [durationMs=3000]
 */
export function showToast(container, message, durationMs = 3000) {
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `<span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, durationMs);
}

/**
 * テキスト・CSV・JSON ファイルをクライアントサイドでダウンロード
 * @param {string} content
 * @param {string} filename
 * @param {string} mimeType
 */
export function downloadTextFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * モーダルのバックドロップクリック & Escape キー閉じを一括登録
 * @param {Array<{el: HTMLElement|null, close: () => void}>} modalClosers
 */
export function bindModalClosers(modalClosers) {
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
}
