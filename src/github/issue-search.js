import { Octokit } from '@octokit/rest';

function getRepositoryFullName(repositoryApiUrl) {
  if (!repositoryApiUrl) {
    return null;
  }

  const segments = new URL(repositoryApiUrl).pathname.split('/').filter(Boolean);
  const repositoryIndex = segments.indexOf('repos');

  if (repositoryIndex === -1 || segments.length <= repositoryIndex + 2) {
    return null;
  }

  return `${segments[repositoryIndex + 1]}/${segments[repositoryIndex + 2]}`;
}

function normalizeIssue(issue) {
  const repositoryApiUrl = issue.repository_url;

  return {
    id: issue.id,
    number: issue.number,
    title: issue.title,
    body: issue.body,
    htmlUrl: issue.html_url,
    state: issue.state,
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    closedAt: issue.closed_at,
    authorLogin: issue.user?.login ?? null,
    labels: (issue.labels ?? []).map((label) =>
      typeof label === 'string' ? label : label.name
    ),
    assignees: (issue.assignees ?? []).map((assignee) => assignee.login),
    commentCount: issue.comments,
    repositoryFullName:
      issue.repository?.full_name ?? getRepositoryFullName(repositoryApiUrl),
    repositoryApiUrl,
  };
}

export function createIssueSearch(client) {
  return async function searchIssues({ keyword, page, perPage }) {
    const response = await client.rest.search.issues({
      q: `${keyword} is:issue is:open`,
      page,
      per_page: perPage,
    });

    return {
      totalCount: response.data.total_count,
      incompleteResults: response.data.incomplete_results,
      page,
      perPage,
      issues: response.data.items.map(normalizeIssue),
    };
  };
}

const octokit = new Octokit(
  process.env.GITHUB_TOKEN ? { auth: process.env.GITHUB_TOKEN } : {}
);

export const searchGitHubIssues = createIssueSearch(octokit);
