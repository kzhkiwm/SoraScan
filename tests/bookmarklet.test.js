import test from 'node:test';
import assert from 'node:assert/strict';

const { BookmarkletEngine } = await import('../js/bookmarklet.js');

const sampleSerials = Array.from({ length: 12 }, (_, idx) => ({
  serial: `TEST000000${String(idx + 1).padStart(2, '0')}TN`
}));

test('BookmarkletEngine.generateTinyCode: 1000文字未満・javascript: 形式・最大10件制限・Reactネイティブセッター維持', () => {
  const code = BookmarkletEngine.generateTinyCode(sampleSerials, { title: '18th' });

  assert.ok(code.startsWith('javascript:'), 'javascript: スキームで始まること');
  assert.ok(code.length < 1000, `Android Chrome 制限対策として 1,000 文字未満であること (現在: ${code.length} 文字)`);
  assert.ok(code.includes('HTMLInputElement.prototype'), 'React 仮想 DOM 用ネイティブセッターを含むこと');
  assert.ok(code.includes("new Event('input'"), 'input イベント発火を含むこと');
  assert.ok(code.includes("new Event('change'"), 'change イベント発火を含むこと');

  // 12件渡しても最大10件にスライスされること
  assert.ok(code.includes('TEST00000010TN'));
  assert.ok(!code.includes('TEST00000011TN'));

  // JS 構文エラーがないこと
  const body = code.replace(/^javascript:/, '');
  assert.doesNotThrow(() => new Function(body));
});

test('BookmarkletEngine.generateCode: 構文エラーなし・主要セレクタと React セッターを維持', () => {
  const code = BookmarkletEngine.generateCode(sampleSerials.slice(0, 3), {
    shortTitle: '18th「イチャイチャ虫」'
  });

  assert.ok(code.startsWith('javascript:'));
  const decoded = decodeURIComponent(code.replace(/^javascript:/, ''));

  assert.ok(decoded.includes('HTMLInputElement.prototype'));
  assert.ok(decoded.includes('input[id^="inputSerial"]'));
  assert.ok(decoded.includes('枠を追加'));
  assert.ok(decoded.includes('TEST00000001TN'));
  assert.ok(decoded.includes('TEST00000003TN'));

  assert.doesNotThrow(() => new Function(decoded));
});
