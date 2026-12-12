const COMMENT_WINDOW_DAYS = 90;
const COMMENTS_PER_PAGE = 100;
const DAY_MS = 86400000;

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
