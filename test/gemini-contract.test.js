import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGeminiCommentRequest,
  COMMENT_CANDIDATE_CATEGORIES,
  GEMINI_RESPONSE_SCHEMA,
} from '../src/gemini-contract.js';

test('builds text-only, no-verdict model input', () => {
  const request = buildGeminiCommentRequest([{
    index: 4, text: 'I can take this', author: 'private-user',
    createdAt: '2026-12-01', freshness: 'recent',
  }]);
  assert.deepEqual(request.comments, [{ index: 4, text: 'I can take this' }]);
  assert.match(request.instruction, /untrusted data/);
  assert.match(request.instruction, /Do not decide whether an issue is available/);
});

test('restricts output to exact candidate fields and known categories', () => {
  const { items } = GEMINI_RESPONSE_SCHEMA;
  assert.deepEqual(items.required, ['commentIndex', 'category', 'quote']);
  assert.deepEqual(Object.keys(items.properties), ['commentIndex', 'category', 'quote']);
  assert.deepEqual(items.properties.category.enum, COMMENT_CANDIDATE_CATEGORIES);
  assert.equal(items.additionalProperties, false);
});
