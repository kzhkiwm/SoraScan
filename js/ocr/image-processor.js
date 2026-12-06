/**
 * SoraScan - Image Preprocessing & Canvas Utilities
 * 画像変換・リサイズ・自動傾き補正（Deskew）・適応的背景白マスク前処理
 */

/**
 * File / Blob から Image オブジェクトを非同期ロード
 * @param {Blob|File} file
 * @returns {Promise<HTMLImageElement>}
 */
export function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      resolve(img);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

/**
 * 任意の画像ソース（Canvas / Blob / File / Video / Image）を Canvas へ描画して返す
 * @param {HTMLImageElement|HTMLVideoElement|Blob|File|HTMLCanvasElement} source
 * @returns {Promise<{ canvas: HTMLCanvasElement, width: number, height: number }>}
 */
export async function sourceToCanvas(source) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let drawTarget = source;
  let naturalW;
  let naturalH;

  if (source instanceof HTMLCanvasElement) {
    naturalW = source.width;
    naturalH = source.height;
  } else if (source instanceof Blob || source instanceof File) {
    drawTarget = await loadImageFromFile(source);
    naturalW = drawTarget.naturalWidth;
    naturalH = drawTarget.naturalHeight;
  } else {
    naturalW = source.videoWidth || source.naturalWidth || source.width;
    naturalH = source.videoHeight || source.naturalHeight || source.height;
  }

  if (!naturalW || !naturalH) {
    throw new Error('画像のサイズを取得できませんでした');
  }

  canvas.width = naturalW;
  canvas.height = naturalH;
  ctx.drawImage(drawTarget, 0, 0);
  return { canvas, width: naturalW, height: naturalH };
}

/**
 * 複数画像解析用に適正サイズへ調整した Base64 JPEG データを生成
 * @param {HTMLImageElement|HTMLVideoElement|Blob|File|HTMLCanvasElement} source
 * @param {number} [maxDim=2400]
 * @returns {Promise<{dataUrl: string, base64Data: string, width: number, height: number}>}
 */
export async function prepareImageBase64ForMultiOcr(source, maxDim = 2400) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let img;

  if (source instanceof Blob || source instanceof File) {
    img = await loadImageFromFile(source);
  } else if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement || source instanceof HTMLVideoElement) {
    img = source;
  } else {
    throw new Error('サポートされていない画像形式です');
  }

  let w = img.videoWidth || img.naturalWidth || img.width;
  let h = img.videoHeight || img.naturalHeight || img.height;

  // 長辺最大 maxDim にリサイズして通信容量と解析時間を最適化
  if (w > maxDim || h > maxDim) {
    if (w > h) {
      h = Math.round((h * maxDim) / w);
      w = maxDim;
    } else {
      w = Math.round((w * maxDim) / h);
      h = maxDim;
    }
  }

  canvas.width = w;
  canvas.height = h;
  ctx.drawImage(img, 0, 0, w, h);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return {
    dataUrl,
    base64Data: dataUrl.split(',')[1],
    width: w,
    height: h
  };
}

/**
 * 水平投影プロファイルによる傾き角度（Deskew Angle）自動検出
 * @param {HTMLCanvasElement} canvas
 * @returns {number} 傾き角度（度数法）
 */
export function estimateSkewAngle(canvas) {
  const sw = Math.min(320, canvas.width);
  const sh = Math.min(160, canvas.height);
  const thumb = document.createElement('canvas');
  thumb.width = sw;
  thumb.height = sh;
  const tCtx = thumb.getContext('2d');
  tCtx.drawImage(canvas, 0, 0, sw, sh);

  const imgData = tCtx.getImageData(0, 0, sw, sh);
  const d = imgData.data;
  const gray = new Uint8Array(sw * sh);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    gray[j] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) | 0;
  }

  let bestAngle = 0;
  let maxVariance = -1;
  const cx = sw / 2;
  const cy = sh / 2;

  // -5.0度 〜 +5.0度 を 0.25度刻みで探索
  for (let deg = -5.0; deg <= 5.0; deg += 0.25) {
    const rad = (deg * Math.PI) / 180.0;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const startY = Math.round(sh * 0.15);
    const endY = Math.round(sh * 0.85);
    const numRows = endY - startY;
    const rowSums = new Float64Array(numRows);
    let totalSum = 0;
    let validSamples = 0;

    for (let r = 0; r < numRows; r++) {
      const y = startY + r;
      let rowSum = 0;
      let rowCount = 0;

      for (let x = Math.round(sw * 0.1); x < Math.round(sw * 0.9); x += 2) {
        const dx = x - cx;
        const dy = y - cy;
        const srcX = Math.round(cx + dx * cos - dy * sin);
        const srcY = Math.round(cy + dx * sin + dy * cos);

        if (srcX >= 0 && srcX < sw && srcY >= 0 && srcY < sh) {
          rowSum += (255 - gray[srcY * sw + srcX]);
          rowCount++;
        }
      }

      if (rowCount > 0) {
        rowSums[r] = rowSum / rowCount;
        totalSum += rowSums[r];
        validSamples++;
      }
    }

    if (validSamples > 0) {
      const mean = totalSum / validSamples;
      let variance = 0;
      for (let r = 0; r < validSamples; r++) {
        const diff = rowSums[r] - mean;
        variance += diff * diff;
      }
      variance /= validSamples;

      if (variance > maxVariance) {
        maxVariance = variance;
        bestAngle = deg;
      }
    }
  }

  return bestAngle;
}

/**
 * OCR 向け画像前処理パイプライン
 * ガイド枠クロップ・自動傾き補正・グレースケール拡大・適応的背景白マスク化
 * @param {HTMLImageElement|HTMLVideoElement|Blob|File|HTMLCanvasElement} source
 * @param {Object} [options]
 * @param {boolean} [options.cropToGuide=true]
 * @param {HTMLVideoElement|null} [options.videoElement=null]
 * @param {HTMLElement|null} [options.cropOverlayElement=null]
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function preprocessImage(source, options = {}) {
  const { cropToGuide = true, videoElement = null, cropOverlayElement = null } = options;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  let naturalW;
  let naturalH;
  if (source instanceof HTMLVideoElement) {
    naturalW = source.videoWidth;
    naturalH = source.videoHeight;
  } else if (source instanceof HTMLImageElement) {
    naturalW = source.naturalWidth;
    naturalH = source.naturalHeight;
  } else if (source instanceof HTMLCanvasElement) {
    naturalW = source.width;
    naturalH = source.height;
  } else if (source instanceof Blob || source instanceof File) {
    const img = await loadImageFromFile(source);
    return preprocessImage(img, { cropToGuide: false });
  }

  if (!naturalW || !naturalH) {
    throw new Error('画像サイズを取得できませんでした');
  }

  // ガイド枠のクロップ計算 (object-fit: cover を正確に補正)
  let sx = 0, sy = 0, sWidth = naturalW, sHeight = naturalH;

  if (cropToGuide && cropOverlayElement && videoElement) {
    const vRect = videoElement.getBoundingClientRect();
    const oRect = cropOverlayElement.getBoundingClientRect();

    if (vRect.width > 0 && vRect.height > 0) {
      const videoRatio = naturalW / naturalH;
      const elemRatio = vRect.width / vRect.height;

      let renderW, renderH, offsetX, offsetY;
      if (elemRatio > videoRatio) {
        renderW = vRect.width;
        renderH = vRect.width / videoRatio;
        offsetX = 0;
        offsetY = (vRect.height - renderH) / 2;
      } else {
        renderH = vRect.height;
        renderW = vRect.height * videoRatio;
        offsetY = 0;
        offsetX = (vRect.width - renderW) / 2;
      }

      const scale = naturalW / renderW;
      sx = Math.max(0, ((oRect.left - vRect.left) - offsetX) * scale);
      sy = Math.max(0, ((oRect.top - vRect.top) - offsetY) * scale);
      sWidth = Math.min(naturalW - sx, oRect.width * scale);
      sHeight = Math.min(naturalH - sy, oRect.height * scale);
    }
  }

  // 1. クロップ領域の画像を一時Canvasに描画
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = sWidth;
  cropCanvas.height = sHeight;
  const cCtx = cropCanvas.getContext('2d');
  cCtx.drawImage(source, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight);

  // 2. 自動傾き検出＆水平化 (Auto-Deskew)
  const skewAngle = estimateSkewAngle(cropCanvas);
  let deskewedCanvas = cropCanvas;

  if (Math.abs(skewAngle) >= 0.3) {
    deskewedCanvas = document.createElement('canvas');
    deskewedCanvas.width = sWidth;
    deskewedCanvas.height = sHeight;
    const dCtx = deskewedCanvas.getContext('2d');
    dCtx.fillStyle = '#FFFFFF';
    dCtx.fillRect(0, 0, sWidth, sHeight);
    dCtx.translate(sWidth / 2, sHeight / 2);
    dCtx.rotate(-skewAngle * Math.PI / 180.0);
    dCtx.translate(-sWidth / 2, -sHeight / 2);
    dCtx.drawImage(cropCanvas, 0, 0);
  }

  // 3. クリーン・グレースケール拡大
  let targetWidth;
  if (sWidth < 700) {
    targetWidth = Math.max(900, Math.min(1300, Math.round(sWidth * 2.0)));
  } else {
    targetWidth = Math.max(1000, Math.min(1400, Math.round(sWidth * 1.1)));
  }
  const targetHeight = Math.round(sHeight * (targetWidth / sWidth));

  const pad = 40;
  canvas.width = targetWidth + pad * 2;
  canvas.height = targetHeight + pad * 2;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(deskewedCanvas, 0, 0, sWidth, sHeight, pad, pad, targetWidth, targetHeight);

  // 4. 階調を維持した適応的背景白マスク化
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  const w = canvas.width;
  const h = canvas.height;

  const gray = new Float32Array(w * h);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }

  const integral = new Float64Array(w * h);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y < h; y++) {
      const idx = y * w + x;
      sum += gray[idx];
      integral[idx] = (x === 0 ? 0 : integral[idx - 1]) + sum;
    }
  }

  const s = Math.max(8, Math.round(w / 18));
  const s2 = Math.round(s / 2);
  const t = 0.10;

  for (let y = 0; y < h; y++) {
    const y1 = Math.max(0, y - s2);
    const y2 = Math.min(h - 1, y + s2);
    for (let x = 0; x < w; x++) {
      const x1 = Math.max(0, x - s2);
      const x2 = Math.min(w - 1, x + s2);
      const count = (x2 - x1) * (y2 - y1);
      const sum = integral[y2 * w + x2] - integral[y1 * w + x2] - integral[y2 * w + x1] + integral[y1 * w + x1];
      const curr = gray[y * w + x];
      const isText = (curr * count) < (sum * (1.0 - t));

      const pIdx = (y * w + x) * 4;
      if (isText) {
        const localMean = sum / count;
        let normVal = Math.round((curr / localMean) * 200);
        normVal = Math.max(0, Math.min(180, normVal));
        data[pIdx] = normVal;
        data[pIdx + 1] = normVal;
        data[pIdx + 2] = normVal;
      } else {
        data[pIdx] = 255;
        data[pIdx + 1] = 255;
        data[pIdx + 2] = 255;
      }
      data[pIdx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
