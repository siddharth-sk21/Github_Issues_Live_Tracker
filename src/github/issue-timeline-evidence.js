const WINDOW_DAYS = 90;
const MAX_PAGES = 10;
const EVENTS_PER_PAGE = 100;
const DAY_MS = 86400000;

export function createIssueTimelineEvidenceScanner(fetchTimeline) {
  return async function scanTimeline({ owner, repo, number, now = new Date() }) {
    const cutoff = now.getTime() - WINDOW_DAYS * DAY_MS;
    const events = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      let pageEvents;
      try {
        pageEvents = await fetchTimeline({ owner, repo, number, page, perPage: EVENTS_PER_PAGE });
      } catch {
        return { events, coverage: { complete: false, windowDays: WINDOW_DAYS, scannedPages: page - 1, failedPage: page } };
      }
      events.push(...pageEvents.filter((event) => new Date(event.createdAt).getTime() >= cutoff));
      if (pageEvents.length < EVENTS_PER_PAGE) {
        return { events, coverage: { complete: true, windowDays: WINDOW_DAYS, scannedPages: page } };
      }
    }
    return { events, coverage: { complete: false, windowDays: WINDOW_DAYS, scannedPages: MAX_PAGES, pageLimit: MAX_PAGES } };
  };
}
