import { Octokit } from '@octokit/rest';

export function createIssueComments(client) {
  return async function getIssueComments({
    owner,
    repo,
    number,
    page = 1,
    perPage = 100,
  }) {
    const response = await client.rest.issues.listComments({
      owner,
      repo,
      issue_number: number,
      page,
      per_page: perPage,
      sort: 'created',
      direction: 'desc',
    });

    return response.data.map((comment) => ({
      id: comment.id,
      author: comment.user?.login ?? null,
      body: comment.body,
      createdAt: comment.created_at,
      updatedAt: comment.updated_at,
      url: comment.html_url,
    }));
  };
}

const octokit = new Octokit(
  process.env.GITHUB_TOKEN ? { auth: process.env.GITHUB_TOKEN } : {}
);

export const getGitHubIssueComments = createIssueComments(octokit);
