/**
 * SoraScan - Camera, Image Processing, QR & OCR Engine
 * Tesseract.js / jsQR / Gemini 3.5 Flash-Lite によるハイブリッド解析ファサード
 */

import {
  isSuffixNearMatch,
  extractSerialFromText,
  parseCandidateSerials,
  substituteChar
} from './ocr/serial-parser.js';
import {
  loadImageFromFile,
  sourceToCanvas,
  prepareImageBase64ForMultiOcr,
  estimateSkewAngle,
  preprocessImage
} from './ocr/image-processor.js';
import {
  callGeminiInteraction,
  extractInteractionText,
  testGeminiApiKey,
  extractCampaignInfoWithGemini,
  recognizeSingleSerialWithGemini,
  recognizeMultipleSerialsWithGemini
} from './ocr/gemini-client.js';

export class ScannerEngine {
  constructor(options = {}) {
    this.videoElement = options.videoElement;
    this.canvasElement = options.canvasElement || (typeof document !== 'undefined' ? document.createElement('canvas') : null);
    this.cropOverlayElement = options.cropOverlayElement;
    this.onQRDetected = options.onQRDetected || (() => { });
    this.onStatusChange = options.onStatusChange || (() => { });

    this.stream = null;
    this.isScanningQR = false;
    this.animationFrameId = null;
    this.tesseractWorker = null;
    this.isTesseractLoading = false;
    this.torchEnabled = false;
    this.audioCtx = null;
  }

  /**
   * カメラの起動
   */
  async startCamera(preferredDeviceId = null) {
    this.stopCamera();

    const isPortrait = typeof window !== 'undefined' && window.innerHeight > window.innerWidth;
    const constraints = {
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: isPortrait ? 1080 : 1920 },
        height: { ideal: isPortrait ? 1920 : 1080 }
      }
    };

    if (preferredDeviceId) {
      constraints.video.deviceId = { exact: preferredDeviceId };
    }

    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      const errMsg = '【HTTP接続の制限】スマートフォンのブラウザ仕様により、HTTPS接続（またはchrome://flags設定）がない場合カメラがブロックされます。「アルバム写真から選択」をご利用いただくか、HTTPS環境でお試しください。';
      this.onStatusChange({ status: 'error', message: errMsg, isHttpsIssue: true });
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const errMsg = 'ブラウザがカメラ機能（getUserMedia）に対応していないか、HTTP接続のため無効化されています。';
      this.onStatusChange({ status: 'error', message: errMsg, isHttpsIssue: true });
      return false;
    }

    try {
      this.onStatusChange({ status: 'starting', message: 'カメラを起動しています...' });
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.videoElement.srcObject = this.stream;
      await this.videoElement.play();

      this.onStatusChange({ status: 'ready', message: 'カメラ準備完了' });
      this.startQRScanning();
      return true;
    } catch (err) {
      console.error('Camera access error:', err);
      let errMsg = 'カメラの起動に失敗しました。';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errMsg = 'カメラの使用が拒否されました。ブラウザのサイト設定でカメラを許可してください。';
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        errMsg = 'カメラデバイスが見つかりませんでした。';
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        errMsg = 'カメラが他のアプリで使用されているか、ハードウェアエラーが発生しました。';
      }
      this.onStatusChange({ status: 'error', message: errMsg, error: err });
      return false;
    }
  }

  /**
   * カメラの停止
   */
  stopCamera() {
    this.stopQRScanning();
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
    this.onStatusChange({ status: 'stopped', message: 'カメラ停止中' });
  }

  /**
   * トーチ（フラッシュライト）のON/OFF切り替え
   */
  async toggleTorch() {
    if (!this.stream) return false;
    const track = this.stream.getVideoTracks()[0];
    if (!track) return false;

    const capabilities = track.getCapabilities ? track.getCapabilities() : {};
    if (!capabilities.torch) return false;

    try {
      this.torchEnabled = !this.torchEnabled;
      await track.applyConstraints({
        advanced: [{ torch: this.torchEnabled }]
      });
      return this.torchEnabled;
    } catch (e) {
      console.warn('Torch control failed:', e);
      return false;
    }
  }

  /**
   * QRコードリアルタイム検出ループ
   */
  startQRScanning() {
    if (this.isScanningQR) return;
    this.isScanningQR = true;

    let lastScanTime = 0;
    const scanInterval = 120;

    const loop = (timestamp) => {
      if (!this.isScanningQR) return;

      if (this.videoElement && this.videoElement.readyState === this.videoElement.HAVE_ENOUGH_DATA) {
        if (timestamp - lastScanTime >= scanInterval) {
          lastScanTime = timestamp;
          this._scanQRFrame();
        }
      }

      this.animationFrameId = requestAnimationFrame(loop);
    };

    this.animationFrameId = requestAnimationFrame(loop);
  }

  stopQRScanning() {
    this.isScanningQR = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * 1フレームからQRコードを読み取り
   */
  _scanQRFrame() {
    if (!window.jsQR || !this.videoElement) return;

    const vWidth = this.videoElement.videoWidth;
    const vHeight = this.videoElement.videoHeight;
    if (vWidth === 0 || vHeight === 0) return;

    const canvas = this.canvasElement;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const scale = Math.min(1, 640 / vWidth);
    const sw = Math.round(vWidth * scale);
    const sh = Math.round(vHeight * scale);

    canvas.width = sw;
    canvas.height = sh;
    ctx.drawImage(this.videoElement, 0, 0, sw, sh);

    try {
      const imgData = ctx.getImageData(0, 0, sw, sh);
      const code = window.jsQR(imgData.data, sw, sh, {
        inversionAttempts: 'dontInvert'
      });

      if (code && code.data) {
        const serial = extractSerialFromText(code.data);
        const isUrl = /^https?:\/\//i.test(code.data.trim());
        if (serial || isUrl) {
          if (serial) {
            this.triggerSuccessEffect();
          }
          this.onQRDetected({
            raw: code.data,
            url: isUrl ? code.data.trim() : null,
            serial,
            source: 'qr'
          });
        }
      }
    } catch (e) {
      // フレーム取得エラーは無視
    }
  }

  /**
   * Tesseract.js Workerの初期化
   */
  async initTesseract(progressCallback) {
    if (this.tesseractWorker) return this.tesseractWorker;
    if (this.isTesseractLoading) {
      while (this.isTesseractLoading) {
        await new Promise(r => setTimeout(r, 100));
      }
      return this.tesseractWorker;
    }

    this.isTesseractLoading = true;
    try {
      this.onStatusChange({ status: 'ocr_loading', message: 'OCRエンジンを準備中...' });

      const worker = await Tesseract.createWorker('eng', 1, {
        logger: m => {
          if (progressCallback && m.status === 'recognizing text') {
            progressCallback(Math.round(m.progress * 100));
          }
        }
      });

      await worker.setParameters({
        tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
        tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK
      });

      this.tesseractWorker = worker;
      this.isTesseractLoading = false;
      this.onStatusChange({ status: 'ocr_ready', message: 'OCRエンジン準備完了' });
      return worker;
    } catch (err) {
      this.isTesseractLoading = false;
      console.error('Tesseract init failed:', err);
      this.onStatusChange({ status: 'error', message: 'OCRエンジンの初期化に失敗しました。', error: err });
      throw err;
    }
  }

  // ---- Gemini API 委譲（後方互換維持） ----

  _callGeminiInteraction(params) {
    return callGeminiInteraction(params);
  }

  testGeminiApiKey(apiKey) {
    return testGeminiApiKey(apiKey);
  }

  _extractInteractionText(resJson) {
    return extractInteractionText(resJson);
  }

  /**
   * 券面全体から作品情報（アルバム・シングル名、応募サイトURL、応募期間等）をスマート抽出
   */
  async extractCampaignInfo(source, options = {}) {
    this.onStatusChange({ status: 'processing', message: '券面から作品名と応募サイトURLを解析中...' });

    const { canvas, width: naturalW, height: naturalH } = await sourceToCanvas(source);

    // 1. Gemini API が使える場合は AI で超高精度抽出（最優先）
    if (options.geminiApiKey) {
      try {
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const base64Data = dataUrl.split(',')[1];
        const parsed = await extractCampaignInfoWithGemini(base64Data, options.geminiApiKey);
        if (parsed) {
          this.triggerSuccessEffect();
          this.onStatusChange({ status: 'done', message: 'Gemini AIで作品名と応募サイトURLを検出しました' });
          return parsed;
        }
      } catch (geminiErr) {
        console.warn('Gemini campaign extraction fallback:', geminiErr);
      }
    }

    // 2. ローカル解析パイプライン（QRコード ＆ 上部黒帯反転OCR）
    let detectedUrl = null;
    let detectedSerial = null;

    if (window.jsQR) {
      const qrCanvas = document.createElement('canvas');
      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
      qrCanvas.width = Math.round(naturalW * scale);
      qrCanvas.height = Math.round(naturalH * scale);
      const qctx = qrCanvas.getContext('2d');
      qctx.drawImage(canvas, 0, 0, qrCanvas.width, qrCanvas.height);

      const imgData = qctx.getImageData(0, 0, qrCanvas.width, qrCanvas.height);
      const qrResult = window.jsQR(imgData.data, qrCanvas.width, qrCanvas.height, {
        inversionAttempts: 'attemptBoth'
      });

      if (qrResult && qrResult.data) {
        if (/^https?:\/\//i.test(qrResult.data)) {
          detectedUrl = qrResult.data.trim();
        }
        detectedSerial = extractSerialFromText(qrResult.data);
      }
    }

    let detectedTitle = null;
    const detectedPeriod = '';

    try {
      const topCanvas = document.createElement('canvas');
      const topCropH = Math.round(naturalH * 0.32);
      topCanvas.width = naturalW;
      topCanvas.height = topCropH;
      const tctx = topCanvas.getContext('2d');

      tctx.drawImage(canvas, 0, 0, naturalW, topCropH, 0, 0, naturalW, topCropH);

      const topData = tctx.getImageData(0, 0, naturalW, topCropH);
      const d = topData.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = 255 - d[i];
        d[i + 1] = 255 - d[i + 1];
        d[i + 2] = 255 - d[i + 2];
      }
      tctx.putImageData(topData, 0, 0);

      const worker = await this.initTesseract();
      await worker.setParameters({ tessedit_char_whitelist: '' });
      const ocrRes = await worker.recognize(topCanvas);
      const rawTitleText = ocrRes.data.text || '';

      const lines = rawTitleText.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
      for (const line of lines) {
        if (line.includes('日向坂') || line.includes('シングル') || line.includes('アルバム') || /『.+』/.test(line)) {
          detectedTitle = line.replace(/発売記念.*$/, '').replace(/スペシャル抽選.*$/, '').trim();
          break;
        }
      }
      if (!detectedTitle && lines.length > 0) {
        detectedTitle = lines[0];
      }
    } catch (ocrErr) {
      console.warn('Local title OCR failed:', ocrErr);
    }

    this.onStatusChange({ status: 'done', message: '作品情報の解析が完了しました' });
    if (detectedTitle || detectedUrl) {
      this.triggerSuccessEffect();
    }

    let shortTitle = '';
    if (detectedTitle) {
      const match = detectedTitle.match(/『([^』]+)』|「([^」]+)」/);
      shortTitle = match ? match[1] || match[2] : detectedTitle.substring(0, 16);
    }

    const serialSuffix = (detectedSerial && detectedSerial.length === 14)
      ? detectedSerial.substring(12, 14)
      : '';

    return {
      title: detectedTitle || '',
      shortTitle: shortTitle || '',
      serialSuffix,
      applyUrl: detectedUrl || '',
      period: detectedPeriod,
      serial: detectedSerial || null
    };
  }

  /**
   * Gemini Vision API による単一券解析
   */
  async recognizeWithGemini(source, apiKey, expectedSuffix = '') {
    if (!apiKey) throw new Error('Gemini APIキーが設定されていません');

    this.onStatusChange({ status: 'processing', message: 'Gemini AIで券面を高精度解析中...' });

    const dataUrl = (source instanceof HTMLCanvasElement)
      ? source.toDataURL('image/jpeg', 0.9)
      : (await sourceToCanvas(source)).canvas.toDataURL('image/jpeg', 0.9);

    const result = await recognizeSingleSerialWithGemini(dataUrl, apiKey, expectedSuffix);

    this.onStatusChange({ status: 'done', message: 'Gemini AI解析完了' });
    if (result.bestSerial) {
      this.triggerSuccessEffect();
    }
    return result;
  }

  _prepareImageBase64ForMultiOcr(source) {
    return prepareImageBase64ForMultiOcr(source);
  }

  /**
   * 並べられた複数応募券の写真から Gemini で全シリアルを一括抽出
   */
  async recognizeMultipleSerialsWithGemini(source, apiKey, expectedSuffix = '') {
    if (!apiKey) throw new Error('Gemini APIキーが設定されていません');

    this.onStatusChange({ status: 'processing', message: 'Gemini AIで複数のシリアルを一括解析中...' });
    const { base64Data } = await prepareImageBase64ForMultiOcr(source);
    const result = await recognizeMultipleSerialsWithGemini(base64Data, apiKey, expectedSuffix);
    this.onStatusChange({ status: 'done', message: `Gemini AI解析完了: ${result.serials.length}件検出` });
    return result;
  }

  /**
   * Tesseract.js による端末内複数シリアル OCR（フォールバック）
   */
  async recognizeMultipleSerialsWithTesseract(source, expectedSuffix = '') {
    this.onStatusChange({ status: 'processing', message: '端末内OCRで複数シリアルを解析中...' });

    const worker = await this.initTesseract();

    try {
      const psmMode = (Tesseract.PSM && Tesseract.PSM.SPARSE_TEXT) ? Tesseract.PSM.SPARSE_TEXT : 11;
      await worker.setParameters({
        tessedit_pageseg_mode: psmMode,
        tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      });
    } catch (e) {
      console.warn('Tesseract setParameters warning:', e);
    }

    const { dataUrl } = await prepareImageBase64ForMultiOcr(source);
    const result = await worker.recognize(dataUrl);
    const fullText = (result.data && result.data.text) ? result.data.text.toUpperCase() : '';

    const regexMatches = fullText.match(/\b[A-Z0-9]{14}\b/g) || [];
    const tokens = fullText.split(/[\s,]+/g).map(t => t.replace(/[^A-Z0-9]/g, ''));

    const allCandidates = [...regexMatches, ...tokens];
    const validSerials = [];
    const seen = new Set();

    allCandidates.forEach(cand => {
      let clean = cand.trim();
      if (clean.length === 14 && /^[A-Z0-9]{14}$/.test(clean)) {
        if (expectedSuffix && expectedSuffix.length === 2) {
          const tail = clean.substring(12, 14);
          if (tail !== expectedSuffix) {
            if (isSuffixNearMatch(tail, expectedSuffix)) {
              clean = clean.substring(0, 12) + expectedSuffix;
            } else {
              return;
            }
          }
        }
        if (!seen.has(clean)) {
          seen.add(clean);
          validSerials.push(clean);
        }
      }
    });

    this.onStatusChange({ status: 'done', message: `端末内OCR完了: ${validSerials.length}件検出` });

    return {
      serials: validSerials,
      rawText: fullText
    };
  }

  /**
   * 現在のカメラプレビューまたは画像ファイルからOCR文字認識を実行
   */
  async captureAndRecognize(source = null, options = {}) {
    const targetSource = source || this.videoElement;
    if (!targetSource) throw new Error('解析対象の画像または映像がありません');

    const expectedSuffix = options.expectedSuffix ? String(options.expectedSuffix).trim().toUpperCase().substring(0, 2) : '';

    if (options.geminiApiKey) {
      try {
        return await this.recognizeWithGemini(targetSource, options.geminiApiKey, expectedSuffix);
      } catch (geminiErr) {
        console.warn('Gemini API failed, falling back to local OCR:', geminiErr);
        this.onStatusChange({ status: 'warning', message: 'Gemini AI通信に失敗したため、端末内OCRに切り替えます...' });
      }
    }

    this.onStatusChange({ status: 'processing', message: '画像を最適化・端末内OCR解析中...' });

    const processedCanvas = await this.preprocessImage(targetSource, options.cropToGuide !== false);
    const worker = await this.initTesseract(options.onProgress);

    await worker.setParameters({
      tessedit_char_whitelist: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK
    });

    let result = await worker.recognize(processedCanvas);
    let rawText = result.data.text || '';
    let confidence = result.data.confidence;
    let extracted = parseCandidateSerials(rawText, expectedSuffix);

    if (!extracted.bestCandidate) {
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SINGLE_LINE });
      const res2 = await worker.recognize(processedCanvas);
      const text2 = res2.data.text || '';
      const ext2 = parseCandidateSerials(text2, expectedSuffix);
      if (ext2.bestCandidate) {
        rawText = text2;
        confidence = res2.data.confidence;
        extracted = ext2;
      } else {
        await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.AUTO });
        const res3 = await worker.recognize(processedCanvas);
        const text3 = res3.data.text || '';
        const ext3 = parseCandidateSerials(text3, expectedSuffix);
        if (ext3.bestCandidate) {
          rawText = text3;
          confidence = res3.data.confidence;
          extracted = ext3;
        }
      }
    }

    this.onStatusChange({ status: 'done', message: '解析完了' });
    if (extracted.bestCandidate) {
      this.triggerSuccessEffect();
    }

    return {
      rawText,
      confidence,
      bestSerial: extracted.bestCandidate,
      candidates: extracted.candidates,
      processedDataUrl: processedCanvas.toDataURL('image/png')
    };
  }

  // ---- 画像処理・シリアルパーサー委譲（後方互換維持） ----

  preprocessImage(source, cropToGuide = true) {
    return preprocessImage(source, {
      cropToGuide,
      videoElement: this.videoElement,
      cropOverlayElement: this.cropOverlayElement
    });
  }

  estimateSkewAngle(canvas) {
    return estimateSkewAngle(canvas);
  }

  isSuffixNearMatch(tail, target) {
    return isSuffixNearMatch(tail, target);
  }

  extractSerialFromText(text, expectedSuffix = '') {
    return extractSerialFromText(text, expectedSuffix);
  }

  parseCandidateSerials(rawText, expectedSuffix = '') {
    return parseCandidateSerials(rawText, expectedSuffix);
  }

  substituteChar(serial, charIndex, targetChar) {
    return substituteChar(serial, charIndex, targetChar);
  }

  _loadImageFromFile(file) {
    return loadImageFromFile(file);
  }

  /**
   * 読み取り成功時のサウンド＆バイブレーション
   */
  triggerSuccessEffect() {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([40, 50, 40]);
      } catch (e) { }
    }

    try {
      if (!this.audioCtx && typeof window !== 'undefined') {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (AudioContext) {
          this.audioCtx = new AudioContext();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
      if (this.audioCtx) {
        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(now);
        osc.stop(now + 0.25);
      }
    } catch (e) {
      // Audio autoplay policy 等の例外は無視
    }
  }
}
