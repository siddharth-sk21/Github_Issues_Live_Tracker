import assert from 'node:assert/strict';
import test from 'node:test';
import { createIssueEvidenceService } from '../src/github/issue-evidence.js';
import { GeminiConfigurationError } from '../src/gemini-config.js';

const issue = { owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z') };

test('combines issue, comment detection, and timeline evidence', async () => {
  const requestedPages = [];
  const getEvidence = createIssueEvidenceService({
    getIssueDetails: async () => ({ title: 'Improve docs' }),
    getIssueComments: async ({ page }) => {
      requestedPages.push(page);
      return page === 1
        ? [{ id: 1, author: 'dev', body: 'I will take this', createdAt: '2026-11-20' }]
        : [];
    },
    getIssueTimeline: async () => [{ event: 'assigned', createdAt: '2026-11-21' }],
    createAnalyzer: () => async () => [{ commentIndex: 0, category: 'commitment', quote: 'I will take this' }],
    maxCommentsPerChunk: 10,
  });
  const result = await getEvidence(issue);
  assert.equal(result.issue.title, 'Improve docs');
  assert.deepEqual(requestedPages, [1, 2]);
  assert.equal(result.comments.detection.candidates[0].author, 'dev');
  assert.equal(result.timeline.events[0].event, 'assigned');
});

test('returns fetched evidence with unavailable detection when Gemini is unconfigured', async () => {
  const getEvidence = createIssueEvidenceService({
    getIssueDetails: async () => ({ title: 'Improve docs' }),
    getIssueComments: async () => [],
    getIssueTimeline: async () => [],
    createAnalyzer: () => { throw new GeminiConfigurationError('Not configured'); },
  });
  const result = await getEvidence(issue);
  assert.equal(result.comments.detection.status, 'unavailable');
  assert.equal(result.comments.coverage.complete, true);
  assert.equal(result.timeline.coverage.complete, true);
});
