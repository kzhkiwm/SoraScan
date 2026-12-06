/**
 * SoraScan - Google Gemini Vision API Client (BYOK)
 * Gemini 3.5 Flash-Lite Interactions API による高精度 OCR・作品情報抽出
 */

import { applySuffixNearCorrection } from './serial-parser.js';

export const GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';

/**
 * Interactions API レスポンスの steps 配列から出力テキストを抽出
 * @param {Object} resJson
 * @returns {string}
 */
export function extractInteractionText(resJson) {
  if (!resJson || typeof resJson !== 'object') return '';

  if (Array.isArray(resJson.steps)) {
    const modelSteps = resJson.steps.filter(step => step && step.type === 'model_output' && Array.isArray(step.content));
    const targetStep = modelSteps[modelSteps.length - 1];
    if (targetStep) {
      const texts = targetStep.content
        .filter(item => item && item.type === 'text' && typeof item.text === 'string')
        .map(item => item.text);
      if (texts.length > 0) {
        return texts.join('').trim();
      }
    }
  }

  // フォールバック: 旧スキーマ outputs / output_text 形式
  if (typeof resJson.output_text === 'string') {
    return resJson.output_text.trim();
  }
  if (Array.isArray(resJson.outputs)) {
    const texts = resJson.outputs
      .filter(item => item && item.type === 'text' && typeof item.text === 'string')
      .map(item => item.text);
    if (texts.length > 0) {
      return texts.join('').trim();
    }
  }

  return '';
}

/**
 * Gemini Interactions API 共通呼び出し
 * @param {Object} params
 * @param {string} params.apiKey
 * @param {string} params.prompt
 * @param {string} params.base64Data
 * @param {string} [params.mimeType='image/jpeg']
 * @param {Object|null} [params.responseSchema=null]
 * @param {number} [params.timeoutMs=25000]
 * @returns {Promise<string>}
 */
export async function callGeminiInteraction({
  apiKey,
  prompt,
  base64Data,
  mimeType = 'image/jpeg',
  responseSchema = null,
  timeoutMs = 25000
}) {
  const payload = {
    model: GEMINI_MODEL,
    input: [
      { type: 'text', text: prompt },
      {
        type: 'image',
        data: base64Data,
        mime_type: mimeType
      }
    ]
  };

  if (responseSchema) {
    payload.response_format = {
      type: 'text',
      mime_type: 'application/json',
      schema: responseSchema
    };
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error?.message || `Gemini API エラー: HTTP ${response.status}`);
    }

    const resJson = await response.json();
    return extractInteractionText(resJson);
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new Error(`Gemini API の応答がタイムアウトしました（${Math.round(timeoutMs / 1000)}秒）`);
    }
    throw err;
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Gemini APIキーの接続テスト（軽量テキスト呼び出し）
 * @param {string} apiKey
 * @returns {Promise<{ok: boolean, model: string, message: string}>}
 */
export async function testGeminiApiKey(apiKey) {
  if (!apiKey || !apiKey.trim()) {
    return { ok: false, model: GEMINI_MODEL, message: 'APIキーが入力されていません' };
  }

  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(GEMINI_INTERACTIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim()
      },
      body: JSON.stringify({
        model: GEMINI_MODEL,
        input: 'Reply with OK.'
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      return {
        ok: false,
        model: GEMINI_MODEL,
        message: errJson.error?.message || `HTTP ${response.status} エラー`
      };
    }
    return {
      ok: true,
      model: GEMINI_MODEL,
      message: `接続成功（${GEMINI_MODEL}）`
    };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return { ok: false, model: GEMINI_MODEL, message: '接続がタイムアウトしました（15秒）' };
    }
    return { ok: false, model: GEMINI_MODEL, message: err?.message || '通信エラーが発生しました' };
  } finally {
    clearTimeout(timerId);
  }
}

/**
 * Gemini による券面からの作品情報抽出
 * @param {string} base64Data
 * @param {string} apiKey
 * @returns {Promise<Object|null>}
 */
export async function extractCampaignInfoWithGemini(base64Data, apiKey) {
  const prompt = `日向坂46のCD封入スペシャル抽選応募シリアルナンバーの券面画像です。
以下の情報を正確に読み取って、JSONのみ（\`\`\`jsonブロックなし、純粋なJSON文字列）で出力してください。

1. "title": 券面上部の黒背景・白抜き文字部分に大きく書かれている作品名・アルバム名・シングル名（例: "日向坂46 18thシングル『イチャイチャ虫』" または "18thシングル『イチャイチャ虫』"）
2. "shortTitle": 作品の短縮通称（例: "18th イチャイチャ虫"）
3. "applyUrl": 券面のQRコードまたは本文中に記載されている公式応募サイトURL（例: "https://ticket.fortunemeets.app/hinatazaka46/18th"）
4. "period": 《応募期間》として本文に書かれている応募期間（例: "2026/09/30 10:00 〜 2026/11/30 23:59"）
5. "serial": シリアルナンバー枠に印字されている英数字14文字（あれば）

JSONフォーマット例:
{"title": "日向坂46 18thシングル『イチャイチャ虫』", "shortTitle": "18th「イチャイチャ虫」", "applyUrl": "https://ticket.fortunemeets.app/hinatazaka46/18th", "period": "2026/09/30 10:00 〜 2026/11/30 23:59", "serial": "JR4KAR7KQ4B8TN"}`;

  let text = await callGeminiInteraction({
    apiKey,
    prompt,
    base64Data,
    mimeType: 'image/jpeg',
    responseSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        shortTitle: { type: 'string' },
        applyUrl: { type: 'string' },
        period: { type: 'string' },
        serial: { type: 'string' }
      }
    }
  });

  if (!text) return null;

  text = text.replace(/^```json/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(text);
  if (parsed && (parsed.title || parsed.applyUrl)) {
    if (parsed.serial && typeof parsed.serial === 'string') {
      const cleanS = parsed.serial.replace(/[^A-Z0-9]/gi, '').toUpperCase();
      if (cleanS.length === 14 && !parsed.serialSuffix) {
        parsed.serialSuffix = cleanS.substring(12, 14);
      }
    }
    return parsed;
  }
  return null;
}

/**
 * Gemini による単一応募券シリアル抽出
 * @param {string} dataUrl
 * @param {string} apiKey
 * @param {string} [expectedSuffix='']
 */
export async function recognizeSingleSerialWithGemini(dataUrl, apiKey, expectedSuffix = '') {
  const base64Data = dataUrl.split(',')[1];

  const suffixHint = (expectedSuffix && expectedSuffix.length === 2)
    ? `\n【作品固有の確定情報（重要ヒント）】\n- このCD作品のシリアルナンバーは、末尾2文字が必ず「${expectedSuffix}」で終わることが確定しています。\n- 末尾2文字の認識・判定にはこの「${expectedSuffix}」を最優先の照合ヒントとして利用し、かすれや類似文字（TとI/1/7、NとM/H、8とBなど）の誤読を防ぎ、正確に判定してください。\n`
    : '';

  const prompt = `日向坂46のCD封入スペシャル抽選応募シリアルナンバーの券面画像です。
${suffixHint}
【重要：シリアルナンバーの位置とレイアウト】
- 券面の下部に「四角い枠線（シリアルボックス）」があり、その枠線の左上に小さく「シリアルナンバー」と日本語で印刷されています。
- その「シリアルナンバー」という文字の真下に、大きなフォントで横1行に印字されている【英大文字と数字の連続する14文字（ハイフンなし）】（例: "JR4KAR7KQ4B8TN"）が目的のシリアルコードです。
- 枠線の右側にはQRコードがあります。

【指示】
- 「シリアルナンバー」の真下にある【14文字の英数字コード】のみを正確に抽出してください。
- 「0（数字のゼロ）」と「O（アルファベットのオー）」、「1（数字のイチ）」と「I（アルファベットのアイ）」、「8（数字のハチ）」と「B（アルファベットのビー）」をフォント形状から厳密に見分けてください。
- 上部の説明文やURL（"18th", "SRCL 13850~1", "TYPE-A", "fortunemeets"など）は絶対に無視してください。
- 余計な説明、前置き、引用符、Markdownは一切含めず、抽出した14文字（例: JR4KAR7KQ4B8TN）のみを出力してください。`;

  const candidateText = await callGeminiInteraction({
    apiKey,
    prompt,
    base64Data,
    mimeType: 'image/jpeg'
  });

  const rawClean = candidateText.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const cleanSerial = applySuffixNearCorrection(rawClean, expectedSuffix);

  return {
    rawText: candidateText,
    confidence: 99,
    bestSerial: cleanSerial,
    candidates: [{ code: cleanSerial, score: 100, source: 'gemini' }],
    processedDataUrl: dataUrl
  };
}

/**
 * Gemini による複数応募券一括シリアル抽出
 * @param {string} base64Data
 * @param {string} apiKey
 * @param {string} [expectedSuffix='']
 * @returns {Promise<{serials: string[], rawText: string}>}
 */
export async function recognizeMultipleSerialsWithGemini(base64Data, apiKey, expectedSuffix = '') {
  const suffixHint = (expectedSuffix && expectedSuffix.length === 2)
    ? `\n【作品固有の確定情報（超重要ヒント）】\n- 対象作品のシリアルナンバーは、末尾2文字が必ず「${expectedSuffix}」です。\n- 各シリアルの末尾2文字は「${expectedSuffix}」であることを前提に照合し、類似文字（TとI/1/7、NとM/H、8とBなど）の誤読を防いでください。\n`
    : '';

  const prompt = `日向坂46のCD封入スペシャル抽選応募シリアルナンバーの応募券が複数枚並べられた画像です。
机や床の上に複数の応募券（シリアルナンバー枠）が並べて撮影されています。
${suffixHint}
【レイアウトとシリアルの特徴】
- 各券面の下部に「四角い枠線（シリアルボックス）」があり、枠線内に大きなフォントで横1行に印字されている【英大文字と数字の連続する14文字（ハイフンなし）】（例: "JR4KAR7KQ4B8TN"）があります。
- 各コードは必ず英数字14文字で構成されています。${expectedSuffix ? `また末尾2文字は「${expectedSuffix}」です。` : ''}
- 「0（数字のゼロ）」と「O（アルファベットのオー）」、「1（数字のイチ）」と「I（アルファベットのアイ）」、「8（数字のハチ）」と「B（アルファベットのビー）」、「3（数字のサン）」と「S（アルファベットのエス）」、「5（数字のゴ）」と「S（アルファベットのエス）」をフォント形状から厳密に見分けてください。

【指示】
- 画像内に写っているすべての応募券から、14文字のシリアルコードを1件も漏らさずにすべて抽出してください。
- 読み取り順序は、視覚的な配置順（上から下、左から右）で並べてください。
- 出力は必ずJSONの文字列配列形式（["CODE1", "CODE2", ...]）のみで出力してください。
- 説明文やMarkdownコードブロックは不要です。純粋なJSON文字列配列のみを出力してください。`;

  const candidateText = (await callGeminiInteraction({
    apiKey,
    prompt,
    base64Data,
    mimeType: 'image/jpeg',
    responseSchema: {
      type: 'array',
      items: { type: 'string' }
    }
  })) || '[]';

  let serials = [];
  try {
    const parsed = JSON.parse(candidateText);
    if (Array.isArray(parsed)) {
      serials = parsed.map(s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''));
    }
  } catch (e) {
    const matches = candidateText.match(/\b[A-Z0-9]{14}\b/gi);
    if (matches) {
      serials = matches.map(s => s.toUpperCase());
    }
  }

  const validSerials = [];
  const seen = new Set();
  serials.forEach(code => {
    let clean = code.trim().toUpperCase();
    if (clean.length === 14 && /^[A-Z0-9]{14}$/.test(clean)) {
      clean = applySuffixNearCorrection(clean, expectedSuffix);
      if (!seen.has(clean)) {
        seen.add(clean);
        validSerials.push(clean);
      }
    }
  });

  return {
    serials: validSerials,
    rawText: candidateText
  };
}
