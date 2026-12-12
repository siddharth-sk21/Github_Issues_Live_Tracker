import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createIssueCommentEvidenceScanner,
  createCommentCandidateAnalyzer,
  createIssueCommentEvidenceService,
  getEvidenceFreshness,
  validateCommentCandidates,
} from '../src/github/issue-comment-evidence.js';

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

test('analyzes collected comments while preserving incomplete scan coverage', async () => {
  let submitted;
  const getEvidence = createIssueCommentEvidenceService(async ({ page }) => {
    if (page === 2) throw new Error('GitHub unavailable');
    return [{ id: 1, author: 'dev', body: 'I will take this', createdAt: '2026-11-20' }];
  }, async (chunk) => {
    submitted = chunk;
    return [{ commentIndex: 0, category: 'commitment', quote: 'I will take this' }];
  }, { maxCommentsPerChunk: 10 });
  const result = await getEvidence({
    owner: 'acme', repo: 'app', number: 42, now: new Date('2026-12-01T00:00:00Z'),
  });

  assert.deepEqual(submitted, [{ index: 0, text: 'I will take this' }]);
  assert.equal(result.coverage.complete, false);
  assert.equal(result.detection.status, 'complete');
  assert.equal(result.detection.candidates[0].author, 'dev');
});

test('labels evidence at exact 30-day and 90-day freshness boundaries', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const daysAgo = (days, extraMs = 0) => new Date(now.getTime() - days * 86400000 - extraMs);
  assert.equal(getEvidenceFreshness(daysAgo(30), now), 'recent');
  assert.equal(getEvidenceFreshness(daysAgo(30, 1), now), 'aging');
  assert.equal(getEvidenceFreshness(daysAgo(90), now), 'aging');
  assert.equal(getEvidenceFreshness(daysAgo(90, 1), now), 'stale');
});

test('keeps only candidates whose exact quote exists in the source comment', () => {
  const comments = [{
    id: 7, author: 'dev', createdAt: '2026-11-20', freshness: 'recent',
    body: "I'll take this issue",
  }];
  const candidates = [
    { commentIndex: 0, category: 'commitment', quote: "I'll take this issue", author: 'forged' },
    { commentIndex: 0, category: 'commitment', quote: 'I will take this issue' },
  ];
  assert.deepEqual(validateCommentCandidates(candidates, comments), [{
    commentIndex: 0, category: 'commitment', quote: "I'll take this issue",
    author: 'dev', createdAt: '2026-11-20', freshness: 'recent',
  }]);
});

test('discards candidates with invalid comment indexes or categories', () => {
  const comments = [{ body: 'I started working on this' }];
  const candidates = [
    { commentIndex: 1, category: 'commitment', quote: 'working on this' },
    { commentIndex: 0, category: 'ownership', quote: 'working on this' },
  ];
  assert.deepEqual(validateCommentCandidates(candidates, comments), []);
});

test('rejects malformed top-level candidate output', () => {
  assert.throws(
    () => validateCommentCandidates(null, []),
    { name: 'TypeError', message: 'Candidates must be an array.' }
  );
});

test('distinguishes an empty result from malformed analyzer output', async () => {
  const comments = [{ body: 'No detected claim' }];
  const analyze = (output) => createCommentCandidateAnalyzer(
    async () => output, { maxCommentsPerChunk: 1 }
  )(comments);
  assert.deepEqual(await analyze([]), { status: 'complete', candidates: [] });
  assert.deepEqual(await analyze(null), { status: 'unavailable', candidates: [] });
});

test('analyzes all comments in bounded text-only chunks', async () => {
  const comments = [
    { body: 'I will take this', author: 'dev', createdAt: '2026-12-01' },
    { body: 'I can handle it', author: 'sam', createdAt: '2026-12-02' },
    { body: 'I started work', author: 'lee', createdAt: '2026-12-03' },
  ];
  const sent = [];
  const analyze = createCommentCandidateAnalyzer(async (chunk) => {
    sent.push(chunk);
    return [{ commentIndex: chunk[0].index, category: 'commitment', quote: chunk[0].text }];
  }, { maxCommentsPerChunk: 2 });
  const result = await analyze(comments);
  assert.deepEqual(sent, [[{ index: 0, text: comments[0].body }, { index: 1, text: comments[1].body }], [{ index: 2, text: comments[2].body }]]);
  assert.equal(result.status, 'complete');
  assert.equal(result.candidates.length, 2);
});

test('keeps completed chunk candidates and marks detection incomplete on failure', async () => {
  const comments = [{ body: 'I will take this' }, { body: 'I am working on it' }];
  const analyze = createCommentCandidateAnalyzer(async (chunk) => {
    if (chunk[0].index === 1) throw new Error('Provider unavailable');
    return [{ commentIndex: 0, category: 'commitment', quote: comments[0].body }];
  }, { maxCommentsPerChunk: 1 });
  const result = await analyze(comments);
  assert.equal(result.status, 'incomplete');
  assert.equal(result.candidates.length, 1);
});
