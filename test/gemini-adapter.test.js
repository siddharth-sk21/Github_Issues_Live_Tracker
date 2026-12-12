import assert from 'node:assert/strict';
import test from 'node:test';
import { createGeminiChunkAnalyzer } from '../src/gemini-adapter.js';

test('sends only text and indexes through the SDK structured-output API', async () => {
  let request;
  const analyze = createGeminiChunkAnalyzer({
    models: { generateContent: async (value) => {
      request = value;
      return { text: '[{"commentIndex":2,"category":"commitment","quote":"I can take this"}]' };
    } },
  }, { model: 'gemini-test' });
  const result = await analyze([{
    index: 2, text: 'I can take this', author: 'private-user',
    createdAt: '2026-12-01', freshness: 'recent',
  }]);

  assert.deepEqual(JSON.parse(request.contents), [{ index: 2, text: 'I can take this' }]);
  assert.equal(request.model, 'gemini-test');
  assert.equal(request.config.responseMimeType, 'application/json');
  assert.equal(request.config.responseJsonSchema.type, 'array');
  assert.deepEqual(result, [{ commentIndex: 2, category: 'commitment', quote: 'I can take this' }]);
});

test('returns malformed model JSON as unavailable output', async () => {
  const analyze = createGeminiChunkAnalyzer({
    models: { generateContent: async () => ({ text: 'not JSON' }) },
  }, { model: 'gemini-test' });
  assert.equal(await analyze([{ index: 0, text: 'hello' }]), null);
});
