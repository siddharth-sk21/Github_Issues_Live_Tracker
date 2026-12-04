import { Octokit } from '@octokit/rest';

function normalizeTimelineEvent(event) {
  if (event.event === 'assigned' || event.event === 'unassigned') {
    return {
      event: event.event,
      createdAt: event.created_at,
      actor: event.actor?.login ?? null,
      assignee: event.assignee?.login ?? null,
    };
  }

  if (event.event === 'closed') {
    return {
      event: event.event,
      createdAt: event.created_at,
      actor: event.actor?.login ?? null,
      stateReason: event.state_reason ?? null,
    };
  }

  if (event.event === 'reopened') {
    return {
      event: event.event,
      createdAt: event.created_at,
      actor: event.actor?.login ?? null,
    };
  }

  if (event.event === 'labeled' || event.event === 'unlabeled') {
    return {
      event: event.event,
      createdAt: event.created_at,
      actor: event.actor?.login ?? null,
      label: event.label?.name ?? null,
    };
  }

  if (event.event === 'cross-referenced' && event.source?.issue) {
    const issue = event.source.issue;
    return {
      event: event.event,
      createdAt: event.created_at,
      actor: event.actor?.login ?? null,
      linkedIssue: {
        number: issue.number,
        title: issue.title,
        state: issue.state,
        url: issue.html_url,
        pullRequestUrl: issue.pull_request?.html_url ?? null,
        mergedAt: issue.pull_request?.merged_at ?? null,
      },
    };
  }

  return {
    event: event.event,
    createdAt: event.created_at,
    actor: event.actor?.login ?? null,
  };
}

export function createIssueTimeline(client) {
  return async function getIssueTimeline({
    owner,
    repo,
    number,
    page = 1,
    perPage = 100,
  }) {
    const response = await client.rest.issues.listEventsForTimeline({
      owner,
      repo,
      issue_number: number,
      page,
      per_page: perPage,
    });

    return response.data.map(normalizeTimelineEvent);
  };
}

const octokit = new Octokit(
  process.env.GITHUB_TOKEN ? { auth: process.env.GITHUB_TOKEN } : {}
);

export const getGitHubIssueTimeline = createIssueTimeline(octokit);
