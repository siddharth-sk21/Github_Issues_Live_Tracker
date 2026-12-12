import { COMMENT_CANDIDATE_CATEGORIES } from '../gemini-contract.js';

const COMMENT_WINDOW_DAYS = 90;
const COMMENTS_PER_PAGE = 100;
const DAY_MS = 86400000;
const CANDIDATE_CATEGORIES = new Set(COMMENT_CANDIDATE_CATEGORIES);

export function validateCommentCandidates(candidates, comments) {
  if (!Array.isArray(candidates)) throw new TypeError('Candidates must be an array.');
  return candidates.filter((candidate) => {
    if (!candidate || typeof candidate !== 'object') return false;
    const { commentIndex, category, quote } = candidate;
    return Number.isInteger(commentIndex) &&
      typeof comments[commentIndex]?.body === 'string' &&
      CANDIDATE_CATEGORIES.has(category) &&
      typeof quote === 'string' &&
      quote.length > 0 &&
      comments[commentIndex].body.includes(quote);
  }).map(({ commentIndex, category, quote }) => {
    const comment = comments[commentIndex];
    return {
      commentIndex, category, quote, author: comment.author ?? null,
      createdAt: comment.createdAt,
      freshness: comment.freshness ?? getEvidenceFreshness(comment.createdAt),
    };
  });
}

export function createCommentCandidateAnalyzer(analyzeChunk, { maxCommentsPerChunk }) {
  if (!Number.isInteger(maxCommentsPerChunk) || maxCommentsPerChunk < 1) {
    throw new RangeError('maxCommentsPerChunk must be a positive integer.');
  }
  return async function analyzeComments(comments) {
    const candidates = [];
    for (let start = 0; start < comments.length; start += maxCommentsPerChunk) {
      const chunk = comments.slice(start, start + maxCommentsPerChunk)
        .map((comment, offset) => ({ index: start + offset, text: comment.body }));
      let output;
      try {
        output = await analyzeChunk(chunk);
      } catch {
        return { status: 'incomplete', candidates };
      }
      if (!Array.isArray(output)) return { status: 'unavailable', candidates };
      candidates.push(...validateCommentCandidates(output, comments));
    }
    return { status: 'complete', candidates };
  };
}

export function createIssueCommentEvidenceService(fetchComments, analyzeChunk, options) {
  const scanComments = createIssueCommentEvidenceScanner(fetchComments);
  const analyzeComments = createCommentCandidateAnalyzer(analyzeChunk, options);
  return async function getIssueCommentEvidence(issue) {
    const scanned = await scanComments(issue);
    return { ...scanned, detection: await analyzeComments(scanned.comments) };
  };
}

export function getEvidenceFreshness(createdAt, now = new Date()) {
  const age = now.getTime() - new Date(createdAt).getTime();
  if (age <= 30 * DAY_MS) return 'recent';
  if (age <= COMMENT_WINDOW_DAYS * DAY_MS) return 'aging';
  return 'stale';
}

export function createIssueCommentEvidenceScanner(fetchComments) {
  return async function scanIssueComments({ owner, repo, number, now = new Date() }) {
    const cutoff = new Date(now.getTime() - COMMENT_WINDOW_DAYS * DAY_MS);
    const comments = [];
    let page = 1;
    let reachedCutoff = false;

    while (!reachedCutoff) {
      let pageComments;
      try {
        pageComments = await fetchComments({ owner, repo, number, page, perPage: COMMENTS_PER_PAGE });
      } catch {
        return { comments, coverage: { complete: false, windowDays: COMMENT_WINDOW_DAYS, scannedPages: page - 1, failedPage: page } };
      }
      for (const comment of pageComments) {
        if (new Date(comment.createdAt) < cutoff) {
          reachedCutoff = true;
          break;
        }
        comments.push({ ...comment, freshness: getEvidenceFreshness(comment.createdAt, now) });
      }
      if (reachedCutoff || pageComments.length === 0) break;
      page += 1;
    }

    return { comments, coverage: { complete: true, windowDays: COMMENT_WINDOW_DAYS, scannedPages: page } };
  };
}
