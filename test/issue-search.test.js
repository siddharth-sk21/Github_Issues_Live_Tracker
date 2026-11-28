import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createIssueSearch } from '../src/github/issue-search.js';

function createMockClient(response) {
  const calls = [];

  return {
    calls,
    client: {
      rest: {
        search: {
          issuesAndPullRequests: async (parameters) => {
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

const issue = {
  id: 501,
  number: 42,
  title: 'Add a feature',
  body: 'Issue details',
  html_url: 'https://github.com/acme/project/issues/42',
  state: 'open',
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-02T00:00:00Z',
  closed_at: null,
  user: { login: 'contributor' },
  labels: [{ name: 'good first issue' }],
  assignees: [{ login: 'maintainer' }],
  comments: 3,
  repository_url: 'https://api.github.com/repos/acme/project',
};

test('searches globally for a normal word and normalizes GitHub results', async () => {
  const { calls, client } = createMockClient({
    total_count: 1,
    incomplete_results: false,
    items: [issue],
  });
  const searchIssues = createIssueSearch(client);

  const results = await searchIssues({
    keyword: 'documentation',
    page: 2,
    perPage: 10,
  });

  assert.deepEqual(calls, [
    { q: '"documentation" is:issue is:open', page: 2, per_page: 10 },
  ]);
  assert.equal(results.totalCount, 1);
  assert.equal(results.incompleteResults, false);
  assert.equal(results.page, 2);
  assert.equal(results.perPage, 10);
  assert.deepEqual(results.issues[0], {
    id: 501,
    number: 42,
    title: 'Add a feature',
    body: 'Issue details',
    htmlUrl: 'https://github.com/acme/project/issues/42',
    state: 'open',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-02T00:00:00Z',
    closedAt: null,
    authorLogin: 'contributor',
    labels: ['good first issue'],
    assignees: ['maintainer'],
    commentCount: 3,
    repositoryFullName: 'acme/project',
    repositoryApiUrl: 'https://api.github.com/repos/acme/project',
  });
});

test('quotes each search word and normalizes repeated whitespace', async () => {
  const { calls, client } = createMockClient({
    total_count: 0,
    incomplete_results: false,
    items: [],
  });

  await createIssueSearch(client)({
    keyword: '  react\t\t hooks  ',
    page: 1,
    perPage: 20,
  });

  assert.equal(calls[0].q, '"react" "hooks" is:issue is:open');
});

test('quotes syntax-like input as plain-text terms', async () => {
  const { calls, client } = createMockClient({
    total_count: 0,
    incomplete_results: false,
    items: [],
  });

  await createIssueSearch(client)({
    keyword: 'is:closed OR -label:bug repo:owner/name',
    page: 1,
    perPage: 20,
  });

  assert.equal(
    calls[0].q,
    '"is:closed" "OR" "-label:bug" "repo:owner/name" is:issue is:open'
  );
});

test('rejects empty input, quotation marks, and backslashes before searching', async () => {
  const { calls, client } = createMockClient({
    total_count: 0,
    incomplete_results: false,
    items: [],
  });
  const searchIssues = createIssueSearch(client);

  for (const keyword of ['   \t ', 'react "is:closed', 'react \\ is:closed']) {
    await assert.rejects(
      searchIssues({ keyword, page: 1, perPage: 20 }),
      TypeError
    );
  }

  assert.deepEqual(calls, []);
});

test('returns GitHub metadata and an empty issue list when no issues match', async () => {
  const { client } = createMockClient({
    total_count: 0,
    incomplete_results: false,
    items: [],
  });

  const results = await createIssueSearch(client)({
    keyword: 'no-such-issue',
    page: 1,
    perPage: 20,
  });

  assert.equal(results.totalCount, 0);
  assert.deepEqual(results.issues, []);
});

test('propagates GitHub API errors to the route error handler', async () => {
  const apiError = new Error('GitHub unavailable');
  const { client } = createMockClient(apiError);

  await assert.rejects(
    createIssueSearch(client)({ keyword: 'bug', page: 1, perPage: 20 }),
    apiError
  );
});

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

test('rejects invalid search parameters without calling GitHub', async (context) => {
  let called = false;
  const server = await listen(
    createApp({
      searchIssues: async () => {
        called = true;
      },
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/search?keyword=%20`
  );

  assert.equal(response.status, 400);
  assert.equal(called, false);
  assert.equal((await response.json()).error.code, 'INVALID_SEARCH_PARAMETERS');
});

test('rejects quoted and backslash input with 400 before searching', async (context) => {
  let called = false;
  const server = await listen(
    createApp({
      searchIssues: async () => {
        called = true;
      },
    })
  );
  context.after(() => server.close());

  for (const keyword of ['%22abc%22', 'abc%5Cdef']) {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/issues/search?keyword=${keyword}`
    );
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_SEARCH_PARAMETERS');
  }

  assert.equal(called, false);
});

test('returns a clear API error response when GitHub search fails', async (context) => {
  const server = await listen(
    createApp({
      searchIssues: async () => {
        throw new Error('GitHub unavailable');
      },
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/search?keyword=bug`
  );

  assert.equal(response.status, 502);
  assert.equal((await response.json()).error.code, 'GITHUB_API_ERROR');
});

test('reports GitHub rate limits with a retry hint', async (context) => {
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
      searchIssues: async () => {
        throw rateLimitError;
      },
    })
  );
  context.after(() => server.close());

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/search?keyword=bug`
  );
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'GITHUB_RATE_LIMITED');
  assert.equal(body.error.retryAfter, '60');
});
