import test from 'node:test';
import assert from 'node:assert/strict';

const { ScannerEngine } = await import('../js/scanner.js');

const scanner = new ScannerEngine();

test('isSuffixNearMatch: 完全一致・OCR混同文字・1文字違いを許容し無関係な2文字を拒否', () => {
  assert.equal(scanner.isSuffixNearMatch('TN', 'TN'), true);
  assert.equal(scanner.isSuffixNearMatch('IN', 'TN'), true); // T <-> I 混同
  assert.equal(scanner.isSuffixNearMatch('TM', 'TN'), true); // N <-> M 混同
  assert.equal(scanner.isSuffixNearMatch('IH', 'TN'), true); // T<->I かつ N<->H 混同
  assert.equal(scanner.isSuffixNearMatch('TX', 'TN'), true); // 1文字一致
  assert.equal(scanner.isSuffixNearMatch('AB', 'TN'), false);
  assert.equal(scanner.isSuffixNearMatch('T', 'TN'), false);
  assert.equal(scanner.isSuffixNearMatch('', 'TN'), false);
});

test('parseCandidateSerials: URL クエリパラメータから14桁シリアルを最優先抽出', () => {
  const url = 'https://ticket.fortunemeets.app/hinatazaka46/18th?code=JR4KAR7KQ4B8TN&from=qr';
  const res = scanner.parseCandidateSerials(url, 'TN');
  assert.equal(res.bestCandidate, 'JR4KAR7KQ4B8TN');
  assert.equal(res.candidates[0].source, 'url_14');
});

test('parseCandidateSerials: 字間ありテキストとアンカー行からシリアル抽出', () => {
  const ocrText = [
    '日向坂46 18thシングル 応募抽選シリアルナンバー',
    'J R 4 K A R 7 K Q 4 B 8 T N',
    'https://ticket.fortunemeets.app/hinatazaka46/18th'
  ].join('\n');

  const res = scanner.parseCandidateSerials(ocrText, 'TN');
  assert.equal(res.bestCandidate, 'JR4KAR7KQ4B8TN');
});

test('parseCandidateSerials: 末尾2文字のOCR誤読を expectedSuffix で自動補正', () => {
  const ocrText = 'シリアルナンバー\nJR4KAR7KQ4B8IM';
  const res = scanner.parseCandidateSerials(ocrText, 'TN');
  assert.equal(res.bestCandidate, 'JR4KAR7KQ4B8TN');
  assert.equal(res.candidates[0].suffixCorrected, true);
});

test('parseCandidateSerials: ブラックリスト語を含む文字列を除外', () => {
  const ocrText = 'HINATAZAKA18TH\nFORTUNEMEETS01\nABCD1234EF56TN';
  const res = scanner.parseCandidateSerials(ocrText, 'TN');
  assert.equal(res.bestCandidate, 'ABCD1234EF56TN');
});

test('substituteChar: 指定位置の1文字を安全に置換', () => {
  assert.equal(scanner.substituteChar('ABCD1234EF56TN', 0, 'Z'), 'ZBCD1234EF56TN');
  assert.equal(scanner.substituteChar('ABCD1234EF56TN', -1, 'Z'), 'ABCD1234EF56TN');
  assert.equal(scanner.substituteChar('ABCD1234EF56TN', 99, 'Z'), 'ABCD1234EF56TN');
});
