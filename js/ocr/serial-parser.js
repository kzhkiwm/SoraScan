/**
 * SoraScan - Serial Number Parser & Suffix Correction (Pure Functions)
 * 日向坂46シリアルナンバー（14桁英大文字数字）の候補抽出・スコアリング・サフィックス補正
 */

// OCR混同文字テーブル (3↔S, 3↔8↔B, S↔5 等)
const CONFUSABLE_MAP = {
  'T': ['I', '1', '7', 'L', 'J', 'Y'],
  'N': ['M', 'H', 'W', 'U', 'K', 'V'],
  '0': ['O', 'Q', 'D', 'U'],
  'O': ['0', 'Q', 'D'],
  '1': ['I', 'L', 'T', '7'],
  'I': ['1', 'L', 'T', '7'],
  '8': ['B', '3', '6', 'S', 'E'],
  'B': ['8', '6', '3', 'E'],
  'E': ['8', 'B', '3'],
  '3': ['S', '8', 'B', 'E', '5'],
  'S': ['3', '5', '8'],
  '5': ['S', '6', '3'],
  '2': ['Z'],
  'Z': ['2']
};

// 説明文やURLに含まれる固定文字列（これらが含まれる場合はシリアルではない）
const BLACKLIST_WORDS = [
  'SRCL', '18TH', '17TH', '16TH', '15TH', '14TH', '13TH', '12TH',
  'FORTUNE', 'MEETS', 'HTTP', 'TICKET', 'HINATAZAKA',
  'TYPEA', 'TYPEB', 'TYPEC', 'TYPED', 'APP'
];

function isCharMatchOrConfusable(c1, c2) {
  if (c1 === c2) return true;
  if (CONFUSABLE_MAP[c1] && CONFUSABLE_MAP[c1].includes(c2)) return true;
  if (CONFUSABLE_MAP[c2] && CONFUSABLE_MAP[c2].includes(c1)) return true;
  return false;
}

function isBlacklisted(str) {
  return BLACKLIST_WORDS.some(w => str.includes(w));
}

/**
 * 2文字のサフィックスが類似（OCR混同文字または1文字違い）しているか判定
 * @param {string} tail - 判定対象の2文字
 * @param {string} target - 期待される2文字サフィックス（例: 'TN'）
 * @returns {boolean}
 */
export function isSuffixNearMatch(tail, target) {
  if (!tail || !target || tail.length !== 2 || target.length !== 2) return false;
  if (tail === target) return true;

  const match0 = isCharMatchOrConfusable(tail[0], target[0]);
  const match1 = isCharMatchOrConfusable(tail[1], target[1]);

  // 両方が一致または混同文字の場合
  if (match0 && match1) return true;

  // 1文字が完全一致しており、もう1文字が英数字の何らかの誤読である場合（1文字違い）
  if ((tail[0] === target[0]) || (tail[1] === target[1])) {
    return true;
  }

  return false;
}

/**
 * 14桁シリアルの末尾2文字が期待サフィックスと類似誤読の場合に補正して返す
 * @param {string} serial
 * @param {string} [expectedSuffix='']
 * @returns {string}
 */
export function applySuffixNearCorrection(serial, expectedSuffix = '') {
  if (!serial || serial.length !== 14) return serial;
  if (!expectedSuffix || expectedSuffix.length !== 2) return serial;
  const tail = serial.substring(12, 14);
  if (tail !== expectedSuffix && isSuffixNearMatch(tail, expectedSuffix)) {
    return serial.substring(0, 12) + expectedSuffix;
  }
  return serial;
}

/**
 * テキストまたはURLから日向坂46のシリアルナンバーらしき文字列を抽出
 * @param {string} text
 * @param {string} [expectedSuffix='']
 * @returns {string|null}
 */
export function extractSerialFromText(text, expectedSuffix = '') {
  if (!text) return null;
  const candidates = parseCandidateSerials(text, expectedSuffix);
  return candidates.bestCandidate;
}

/**
 * OCR抽出テキストからシリアル候補を複数抽出・スコアリング
 * アルバム共通の末尾2文字（expectedSuffix）を最優先ヒントとして活用し、スコア加算・誤読自動補正を実施
 * @param {string} rawText
 * @param {string} [expectedSuffix=''] - 例: 'TN'
 * @returns {{ bestCandidate: string|null, candidates: Array<Object> }}
 */
export function parseCandidateSerials(rawText, expectedSuffix = '') {
  if (!rawText) return { bestCandidate: null, candidates: [] };

  const suffix = expectedSuffix ? String(expectedSuffix).trim().toUpperCase().substring(0, 2) : '';
  const lines = rawText.split(/[\r\n]+/);
  let candidates = [];
  const fullTextUpper = rawText.toUpperCase();

  // 1. URLクエリパラメータのチェック (QRコード読み取り時)
  const pUrl14 = /[?&](?:code|serial|ticket|c)=([A-Z0-9]{14})(?:&|$)/i;
  const urlMatch14 = fullTextUpper.match(pUrl14);
  if (urlMatch14 && urlMatch14[1]) {
    return {
      bestCandidate: urlMatch14[1],
      candidates: [{ code: urlMatch14[1], score: 100, source: 'url_14' }]
    };
  }

  const pUrlGeneric = /[?&](?:code|serial|ticket|c)=([A-Z0-9\-]+)/i;
  const urlMatchGeneric = fullTextUpper.match(pUrlGeneric);
  if (urlMatchGeneric && urlMatchGeneric[1]) {
    const cleanUrl = urlMatchGeneric[1].replace(/[^A-Z0-9]/gi, '');
    if (cleanUrl.length === 14) {
      return {
        bestCandidate: cleanUrl,
        candidates: [{ code: cleanUrl, score: 100, source: 'url_clean_14' }]
      };
    } else if (cleanUrl.length >= 10 && cleanUrl.length <= 16) {
      candidates.push({ code: cleanUrl, raw: urlMatchGeneric[1], score: 85 });
    }
  }

  // 2. 「シリアルナンバー」というキーワードの出現行を検出（アンカー特定）
  let serialAnchorLineIndex = -1;
  lines.forEach((line, idx) => {
    const lower = line.toLowerCase();
    if (lower.includes('シリアル') || lower.includes('ナンバー') || lower.includes('serial') || lower.includes('number')) {
      serialAnchorLineIndex = idx;
    }
  });

  // 3. ちょうど14文字の連続英数字
  const pExact14 = /\b[A-Z0-9]{14}\b/g;
  const mExact14 = fullTextUpper.match(pExact14);
  if (mExact14) {
    mExact14.forEach(c => {
      if (!isBlacklisted(c) && !candidates.some(cand => cand.code === c)) {
        const hasLetter = /[A-Z]/.test(c);
        const hasDigit = /[0-9]/.test(c);
        const score = (hasLetter && hasDigit) ? 100 : 85;
        candidates.push({ code: c, raw: c, score });
      }
    });
  }

  // 4. 行ごとに空白・記号を除去して「ちょうど14文字」になるもの
  // 例: 実物のように文字間に字間がある場合 ("J R 4 K A R 7 K Q 4 B 8 T N")
  lines.forEach((line, idx) => {
    const cleanLine = line.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    if (isBlacklisted(cleanLine)) return;

    const isRightAfterAnchor = (serialAnchorLineIndex !== -1 && (idx === serialAnchorLineIndex + 1 || idx === serialAnchorLineIndex));
    const anchorBonus = isRightAfterAnchor ? 50 : 0;

    if (cleanLine.length === 14 && !candidates.some(c => c.code === cleanLine)) {
      const hasLetter = /[A-Z]/.test(cleanLine);
      const hasDigit = /[0-9]/.test(cleanLine);
      const baseScore = (hasLetter && hasDigit) ? 105 : 90;
      candidates.push({ code: cleanLine, raw: line.trim(), score: baseScore + anchorBonus });
    } else if (cleanLine.length > 14) {
      if (suffix && suffix.length === 2) {
        let sPos = cleanLine.indexOf(suffix);
        while (sPos !== -1) {
          if (sPos >= 12) {
            const subFromSuffix = cleanLine.substring(sPos - 12, sPos + 2);
            if (!isBlacklisted(subFromSuffix) && !candidates.some(c => c.code === subFromSuffix)) {
              candidates.push({ code: subFromSuffix, raw: line.trim(), score: 110 + anchorBonus, source: 'suffix_aligned' });
            }
          }
          sPos = cleanLine.indexOf(suffix, sPos + 1);
        }
      }

      for (let i = 0; i <= cleanLine.length - 14; i++) {
        const sub = cleanLine.substring(i, i + 14);
        if (!isBlacklisted(sub) && !candidates.some(c => c.code === sub)) {
          candidates.push({ code: sub, raw: line.trim(), score: 85 - i * 2 + anchorBonus });
        }
      }
    } else if (cleanLine.length >= 12 && cleanLine.length <= 16 && !candidates.some(c => c.code === cleanLine)) {
      candidates.push({ code: cleanLine, raw: line.trim(), score: 65 + anchorBonus });
    }
  });

  // 5. expectedSuffix（アルバム共通末尾2文字）に基づくスコアリングボーナス & 誤読自動補正候補生成
  if (suffix && suffix.length === 2) {
    const generatedCandidates = [];

    candidates.forEach(cand => {
      if (cand.code && cand.code.length === 14) {
        const tail = cand.code.substring(12, 14);
        if (tail === suffix) {
          cand.score += 35;
          cand.suffixMatched = true;
        } else if (isSuffixNearMatch(tail, suffix)) {
          const correctedCode = cand.code.substring(0, 12) + suffix;
          const alreadyExists = candidates.some(c => c.code === correctedCode) || generatedCandidates.some(c => c.code === correctedCode);
          if (!alreadyExists) {
            generatedCandidates.push({
              code: correctedCode,
              raw: cand.raw,
              score: cand.score + 25,
              source: 'suffix_corrected',
              originalCode: cand.code,
              suffixCorrected: true
            });
          }
        }
      }
    });

    if (generatedCandidates.length > 0) {
      candidates = candidates.concat(generatedCandidates);
    }
  }

  // 重複除去（同一codeの中で最高scoreを残す）
  const uniqueMap = new Map();
  candidates.forEach(c => {
    const existing = uniqueMap.get(c.code);
    if (!existing || c.score > existing.score) {
      uniqueMap.set(c.code, c);
    }
  });
  candidates = Array.from(uniqueMap.values());

  // スコア降順ソート
  candidates.sort((a, b) => b.score - a.score);

  return {
    bestCandidate: candidates.length > 0 ? candidates[0].code : null,
    candidates
  };
}

/**
 * 誤認識しやすい文字の相互変換ヘルパー
 * @param {string} serial
 * @param {number} charIndex
 * @param {string} targetChar
 * @returns {string}
 */
export function substituteChar(serial, charIndex, targetChar) {
  if (charIndex < 0 || charIndex >= serial.length) return serial;
  return serial.substring(0, charIndex) + targetChar + serial.substring(charIndex + 1);
}
