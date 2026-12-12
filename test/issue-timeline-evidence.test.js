import assert from 'node:assert/strict';
import test from 'node:test';
import { createIssueTimelineEvidenceScanner } from '../src/github/issue-timeline-evidence.js';

test('scans timeline pages and keeps only events from the 90-day window', async () => {
  const firstPage = [
    { event: 'assigned', createdAt: '2026-11-20' },
    ...Array.from({ length: 99 }, () => ({ event: 'closed', createdAt: '2026-08-01' })),
  ];
  const pages = [
    firstPage, [],
  ];
  const scan = createIssueTimelineEvidenceScanner(async ({ page }) => pages[page - 1]);
  const result = await scan({
    owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z'),
  });
  assert.deepEqual(result.events.map(({ event }) => event), ['assigned']);
  assert.deepEqual(result.coverage, { complete: true, windowDays: 90, scannedPages: 2 });
});

test('preserves recent timeline events and marks coverage incomplete on failure', async () => {
  const firstPage = [
    { event: 'assigned', createdAt: '2026-11-20' },
    ...Array.from({ length: 99 }, () => ({ event: 'closed', createdAt: '2026-08-01' })),
  ];
  const scan = createIssueTimelineEvidenceScanner(async ({ page }) => {
    if (page === 2) throw new Error('GitHub unavailable');
    return firstPage;
  });
  const result = await scan({
    owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z'),
  });
  assert.equal(result.events.length, 1);
  assert.deepEqual(result.coverage, {
    complete: false, windowDays: 90, scannedPages: 1, failedPage: 2,
  });
});

test('marks timeline coverage incomplete when the ten-page limit is reached', async () => {
  const scan = createIssueTimelineEvidenceScanner(async () =>
    Array.from({ length: 100 }, () => ({ createdAt: '2026-11-20' }))
  );
  const result = await scan({
    owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z'),
  });
  assert.deepEqual(result.coverage, {
    complete: false, windowDays: 90, scannedPages: 10, pageLimit: 10,
  });
});
