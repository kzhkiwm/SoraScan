import test from 'node:test';
import assert from 'node:assert/strict';

const { escapeHtml } = await import('../js/utils/dom.js');

test('escapeHtml: 危険な HTML 特殊文字をすべてエスケープ', () => {
  assert.equal(
    escapeHtml('<script>alert("xss" & \'test\')</script>'),
    '&lt;script&gt;alert(&quot;xss&quot; &amp; &#39;test&#39;)&lt;/script&gt;'
  );
  assert.equal(escapeHtml(''), '');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(12345), '12345');
});
