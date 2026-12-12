import assert from 'node:assert/strict';
import test from 'node:test';
import { createGeminiAnalyzer, createGeminiClient } from '../src/gemini-client.js';
import { getGeminiConfig } from '../src/gemini-config.js';

const readyEnv = {
  GOOGLE_CLOUD_PROJECT: 'tracker-project', GOOGLE_CLOUD_LOCATION: 'us-central1',
  GEMINI_MODEL: 'gemini-model', GEMINI_ZDR_CONFIRMED: 'true',
  GEMINI_CACHING_DISABLED: 'true',
};

test('requires project routing and explicit ZDR/caching confirmations', () => {
  assert.throws(() => getGeminiConfig({ ...readyEnv, GOOGLE_CLOUD_PROJECT: '' }), /project, location/);
  assert.throws(() => getGeminiConfig({ ...readyEnv, GEMINI_ZDR_CONFIRMED: 'false' }), /ZDR/);
  assert.throws(() => getGeminiConfig({ ...readyEnv, GEMINI_CACHING_DISABLED: 'false' }), /caching/);
});

test('returns normalized model routing settings after confirmations', () => {
  assert.deepEqual(getGeminiConfig(readyEnv), {
    projectId: 'tracker-project', location: 'us-central1', model: 'gemini-model',
  });
});

test('creates a Vertex SDK client only after readiness checks', () => {
  assert.ok(createGeminiClient(readyEnv));
  assert.equal(typeof createGeminiAnalyzer(readyEnv), 'function');
  assert.throws(() => createGeminiClient({ ...readyEnv, GEMINI_ZDR_CONFIRMED: 'false' }), /ZDR/);
});
