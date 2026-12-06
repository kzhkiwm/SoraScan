import test from 'node:test';
import assert from 'node:assert/strict';

const { GEMINI_MODEL, extractInteractionText } = await import('../js/ocr/gemini-client.js');

test('GEMINI_MODEL: 現行モデル gemini-3.5-flash-lite が維持されていること', () => {
  assert.equal(GEMINI_MODEL, 'gemini-3.5-flash-lite');
});

test('extractInteractionText: steps / output_text / outputs 形式から正しくテキスト抽出', () => {
  assert.equal(
    extractInteractionText({
      steps: [
        { type: 'thought', content: [{ type: 'text', text: 'thinking...' }] },
        { type: 'model_output', content: [{ type: 'text', text: 'JR4KAR7KQ4B8TN' }] }
      ]
    }),
    'JR4KAR7KQ4B8TN'
  );

  assert.equal(extractInteractionText({ output_text: '  ["ABCD1234EF56TN"]  ' }), '["ABCD1234EF56TN"]');

  assert.equal(
    extractInteractionText({
      outputs: [{ type: 'text', text: 'PART1' }, { type: 'text', text: 'PART2' }]
    }),
    'PART1PART2'
  );

  assert.equal(extractInteractionText(null), '');
  assert.equal(extractInteractionText({}), '');
});
