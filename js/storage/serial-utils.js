/**
 * SoraScan - Pure Serial & URL Domain Utilities
 * ストレージ非依存のシリアル正規化・URLサニタイズ・一括テキストパーサー
 */

/**
 * シリアル番号の正規化（ハイフン・空白・アンダースコア除去・大文字化・トリム）
 * @param {unknown} str
 * @returns {string}
 */
export function normalizeSerial(str) {
  if (!str) return '';
  return str.toString().trim().toUpperCase().replace(/[\s\-_]/g, '');
}

/**
 * 表示用フォーマット（日向坂46公式仕様: ハイフンなしの連続文字列）
 * @param {unknown} str
 * @returns {string}
 */
export function formatSerialForDisplay(str) {
  return normalizeSerial(str);
}

/**
 * シリアル末尾2文字（サフィックス）の正規化
 * @param {unknown} suffix
 * @returns {string} 2文字以内の大文字英数字
 */
export function normalizeSuffix(suffix) {
  if (!suffix || typeof suffix !== 'string') return '';
  return suffix.replace(/[^A-Za-z0-9]/g, '').toUpperCase().substring(0, 2);
}

/**
 * 安全な HTTP/HTTPS URL か検証し、安全なら正規化 URL、不正・危険プロトコルなら空文字を返す
 * @param {unknown} urlStr
 * @returns {string}
 */
export function sanitizeUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return '';
  const trimmed = urlStr.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return '';
  } catch (e) {
    return '';
  }
}

/**
 * シリアル登録画面へ直行する URL を取得
 * forTUNE meets (ticket.fortunemeets.app) でハッシュ指定がない場合は自動で #/registration を付与
 * @param {unknown} urlStr
 * @returns {string}
 */
export function getDirectRegistrationUrl(urlStr) {
  const safe = sanitizeUrl(urlStr);
  if (!safe) return '';
  try {
    const u = new URL(safe);
    if (u.hostname.includes('fortunemeets.app') && (!u.hash || u.hash === '#/' || u.hash === '')) {
      u.hash = '#/registration';
      return u.href;
    }
    return safe;
  } catch (e) {
    return safe;
  }
}

/**
 * 一括入力テキストをトークン分割・検証・既存照合して分類する純粋関数
 * @param {string} rawText
 * @param {string} expectedSuffix
 * @param {Map<string, Object>} existingSerialMap
 * @returns {Object}
 */
export function parseBatchSerialTokens(rawText, expectedSuffix = '', existingSerialMap = new Map()) {
  if (!rawText || typeof rawText !== 'string') {
    return {
      expectedSuffix: '',
      totalTokens: 0,
      validCount: 0,
      newSerials: [],
      existingSerials: [],
      duplicateInInputCount: 0,
      invalidCount: 0,
      invalidSamples: []
    };
  }

  const tokens = rawText.split(/[\s,]+/g).map(t => t.trim()).filter(t => t.length > 0);
  const validTokens = [];
  const invalidTokens = [];
  const seenInInput = new Set();
  let duplicateInInputCount = 0;

  tokens.forEach(tok => {
    const clean = normalizeSerial(tok);
    if (!clean) return;

    const is14Alphanum = clean.length === 14 && /^[A-Z0-9]{14}$/.test(clean);
    const matchesSuffix = !expectedSuffix || (clean.length === 14 && clean.substring(12, 14) === expectedSuffix);

    if (is14Alphanum && matchesSuffix) {
      if (seenInInput.has(clean)) {
        duplicateInInputCount++;
      } else {
        seenInInput.add(clean);
        validTokens.push(clean);
      }
    } else {
      invalidTokens.push({
        token: tok,
        clean,
        reason: !is14Alphanum ? 'length_or_char' : 'suffix_mismatch'
      });
    }
  });

  const newSerials = [];
  const existingSerials = [];

  validTokens.forEach(cleanSerial => {
    if (existingSerialMap.has(cleanSerial)) {
      existingSerials.push({
        serial: cleanSerial,
        existingRecord: existingSerialMap.get(cleanSerial)
      });
    } else {
      newSerials.push({ serial: cleanSerial });
    }
  });

  return {
    expectedSuffix,
    totalTokens: tokens.length,
    validCount: validTokens.length,
    newSerials,
    existingSerials,
    duplicateInInputCount,
    invalidCount: invalidTokens.length,
    invalidSamples: invalidTokens.slice(0, 5)
  };
}
