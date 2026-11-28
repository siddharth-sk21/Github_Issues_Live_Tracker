import { Octokit } from '@octokit/rest';

function normalizeIssueDetails(issue, owner, repo) {
  return {
    id: issue.id,
    number: issue.number,
    repository: issue.repository?.full_name ?? `${owner}/${repo}`,
    title: issue.title,
    body: issue.body,
    state: issue.state,
    stateReason: issue.state_reason,
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    closedAt: issue.closed_at,
    author: issue.user?.login ?? null,
    labels: (issue.labels ?? []).map((label) =>
      typeof label === 'string' ? label : label.name
    ),
    assignees: (issue.assignees ?? []).map((assignee) => assignee.login),
    commentCount: issue.comments,
    locked: issue.locked,
    lockReason: issue.active_lock_reason,
    milestone: issue.milestone
      ? {
          number: issue.milestone.number,
          title: issue.milestone.title,
          state: issue.milestone.state,
          dueOn: issue.milestone.due_on,
        }
      : null,
    authorAssociation: issue.author_association,
  };
}

export function createIssueDetails(client) {
  return async function getIssueDetails({ owner, repo, number }) {
    const response = await client.rest.issues.get({
      owner,
      repo,
      issue_number: number,
    });

    return normalizeIssueDetails(response.data, owner, repo);
  };
}

const octokit = new Octokit(
  process.env.GITHUB_TOKEN ? { auth: process.env.GITHUB_TOKEN } : {}
);

export const getGitHubIssueDetails = createIssueDetails(octokit);
