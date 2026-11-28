import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createIssueDetails } from '../src/github/issue-details.js';

function createMockClient(response) {
  const calls = [];

  return {
    calls,
    client: {
      rest: {
        issues: {
          get: async (parameters) => {
            calls.push(parameters);
            if (response instanceof Error) {
              throw response;
            }
            return { data: response };
          },
        },
      },
    },
  };
}

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

const githubIssue = {
  id: 501,
  number: 42,
  title: 'Add a feature',
  body: 'Issue details',
  state: 'closed',
  state_reason: 'completed',
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-02T00:00:00Z',
  closed_at: '2025-01-03T00:00:00Z',
  user: { login: 'contributor' },
  labels: [{ name: 'enhancement' }],
  assignees: [{ login: 'maintainer' }],
  comments: 3,
  locked: true,
  active_lock_reason: 'resolved',
  milestone: {
    number: 5,
    title: 'v1',
    state: 'open',
    due_on: '2025-02-01T00:00:00Z',
  },
  author_association: 'CONTRIBUTOR',
  repository: { full_name: 'canonical/project' },
};

test('fetches and normalizes the requested GitHub issue fields', async () => {
  const { calls, client } = createMockClient(githubIssue);
  const issue = await createIssueDetails(client)({
    owner: 'requested-owner',
    repo: 'requested-repo',
    number: 42,
  });

  assert.deepEqual(calls, [
    {
      owner: 'requested-owner',
      repo: 'requested-repo',
      issue_number: 42,
    },
  ]);
  assert.deepEqual(issue, {
    id: 501,
    number: 42,
    repository: 'canonical/project',
    title: 'Add a feature',
    body: 'Issue details',
    state: 'closed',
    stateReason: 'completed',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-02T00:00:00Z',
    closedAt: '2025-01-03T00:00:00Z',
    author: 'contributor',
    labels: ['enhancement'],
    assignees: ['maintainer'],
    commentCount: 3,
    locked: true,
    lockReason: 'resolved',
    milestone: {
      number: 5,
      title: 'v1',
      state: 'open',
      dueOn: '2025-02-01T00:00:00Z',
    },
    authorAssociation: 'CONTRIBUTOR',
  });
});

test('falls back to the requested repository name when GitHub omits it', async () => {
  const { client } = createMockClient({ ...githubIssue, repository: undefined });
  const issue = await createIssueDetails(client)({
    owner: 'acme',
    repo: 'project',
    number: 42,
  });

  assert.equal(issue.repository, 'acme/project');
});

test('validates issue route parameters before calling the service', async (context) => {
  let called = false;
  const server = await listen(
    createApp({
      getIssueDetails: async () => {
        called = true;
      },
    })
  );
  context.after(() => server.close());

  for (const path of [
    '/api/issues/bad%20owner/project/42',
    '/api/issues/acme/bad%20repo/42',
    '/api/issues/acme/project/0',
    '/api/issues/acme/project/not-a-number',
  ]) {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}${path}`
    );

    assert.equal(response.status, 400);
    assert.equal(
      (await response.json()).error.code,
      'INVALID_ISSUE_PARAMETERS'
    );
  }

  assert.equal(called, false);
});

test('returns normalized issue details from the endpoint', async (context) => {
  const server = await listen(
    createApp({
      getIssueDetails: async (parameters) => ({
        ...githubIssue,
        repository: `${parameters.owner}/${parameters.repo}`,
        number: parameters.number,
      }),
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/acme/project/42`
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.repository, 'acme/project');
  assert.equal(body.number, 42);
});

test('returns a generic 404 without exposing private-resource details', async (context) => {
  const notFoundError = new Error(
    'Secret repository does not exist or is inaccessible.'
  );
  notFoundError.status = 404;
  const server = await listen(
    createApp({
      getIssueDetails: async () => {
        throw notFoundError;
      },
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/acme/project/42`
  );
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.equal(body.error.code, 'ISSUE_NOT_FOUND');
  assert.equal(JSON.stringify(body).includes('Secret'), false);
});

test('preserves rate-limit handling for issue detail requests', async (context) => {
  const rateLimitError = new Error('API rate limit exceeded');
  rateLimitError.status = 403;
  rateLimitError.response = {
    headers: {
      'x-ratelimit-remaining': '0',
      'retry-after': '60',
    },
  };
  const server = await listen(
    createApp({
      getIssueDetails: async () => {
        throw rateLimitError;
      },
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/acme/project/42`
  );
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'GITHUB_RATE_LIMITED');
  assert.equal(body.error.retryAfter, '60');
});

test('returns a generic 502 for other GitHub API errors', async (context) => {
  const server = await listen(
    createApp({
      getIssueDetails: async () => {
        throw new Error('Upstream failure');
      },
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/acme/project/42`
  );
  const body = await response.json();

  assert.equal(response.status, 502);
  assert.equal(body.error.code, 'GITHUB_API_ERROR');
});
