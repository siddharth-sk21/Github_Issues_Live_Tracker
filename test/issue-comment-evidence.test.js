import assert from 'node:assert/strict';
import test from 'node:test';
import { createIssueCommentEvidenceScanner, getEvidenceFreshness } from '../src/github/issue-comment-evidence.js';

test('scans comment pages until it reaches the 90-day cutoff', async () => {
  const requestedPages = [];
  const pages = [
    [{ id: 1, createdAt: '2026-10-10T00:00:00Z' }],
    [{ id: 2, createdAt: '2026-09-10T00:00:00Z' }, { id: 3, createdAt: '2026-09-01T00:00:00Z' }],
  ];
  const scan = createIssueCommentEvidenceScanner(async ({ page }) => {
    requestedPages.push(page);
    return pages[page - 1] ?? [];
  });
  const result = await scan({ owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z') });

  assert.deepEqual(requestedPages, [1, 2]);
  assert.deepEqual(result.comments.map(({ id }) => id), [1, 2]);
  assert.equal(result.coverage.complete, true);
  assert.equal(result.coverage.scannedPages, 2);
});

test('preserves collected comments and marks coverage incomplete on page failure', async () => {
  const scan = createIssueCommentEvidenceScanner(async ({ page }) => {
    if (page === 2) throw new Error('GitHub unavailable');
    return [{ id: 1, createdAt: '2026-10-10T00:00:00Z' }];
  });
  const result = await scan({ owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z') });

  assert.deepEqual(result.comments.map(({ id }) => id), [1]);
  assert.equal(result.coverage.complete, false);
  assert.equal(result.coverage.scannedPages, 1);
  assert.equal(result.coverage.failedPage, 2);
});

test('labels evidence at exact 30-day and 90-day freshness boundaries', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const daysAgo = (days, extraMs = 0) => new Date(now.getTime() - days * 86400000 - extraMs);
  assert.equal(getEvidenceFreshness(daysAgo(30), now), 'recent');
  assert.equal(getEvidenceFreshness(daysAgo(30, 1), now), 'aging');
  assert.equal(getEvidenceFreshness(daysAgo(90), now), 'aging');
  assert.equal(getEvidenceFreshness(daysAgo(90, 1), now), 'stale');
});
