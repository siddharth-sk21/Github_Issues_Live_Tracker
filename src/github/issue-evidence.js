import { createGeminiAnalyzer } from '../gemini-client.js';
import { GeminiConfigurationError } from '../gemini-config.js';
import {
  createCommentCandidateAnalyzer,
  createIssueCommentEvidenceScanner,
} from './issue-comment-evidence.js';
import { createIssueTimelineEvidenceScanner } from './issue-timeline-evidence.js';

export function createIssueEvidenceService({
  getIssueDetails, getIssueComments, getIssueTimeline,
  createAnalyzer = createGeminiAnalyzer, maxCommentsPerChunk = 10,
}) {
  const scanComments = createIssueCommentEvidenceScanner(getIssueComments);
  const scanTimeline = createIssueTimelineEvidenceScanner(getIssueTimeline);
  return async function getIssueEvidence(issue) {
    const [details, comments, timeline] = await Promise.all([
      getIssueDetails(issue), scanComments(issue), scanTimeline(issue),
    ]);
    let detection;
    try {
      detection = await createCommentCandidateAnalyzer(
        createAnalyzer(), { maxCommentsPerChunk }
      )(comments.comments);
    } catch (error) {
      if (!(error instanceof GeminiConfigurationError)) throw error;
      detection = { status: 'unavailable', candidates: [] };
    }
    return { issue: details, comments: { ...comments, detection }, timeline };
  };
}
