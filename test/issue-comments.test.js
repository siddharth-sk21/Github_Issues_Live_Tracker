import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createIssueComments } from '../src/github/issue-comments.js';

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

test('fetches and normalizes issue comments', async () => {
  let requestParameters;
  const comment = {
    id: 7,
    user: { login: 'dev' },
    body: 'I can take this',
    created_at: '2025-01-01',
    updated_at: '2025-01-02',
    html_url: 'https://github.com/acme/app/issues/42#issuecomment-7',
  };
  const getComments = createIssueComments({
    rest: {
      issues: {
        listComments: async (parameters) => {
          requestParameters = parameters;
          return { data: [comment] };
        },
      },
    },
  });

  const result = await getComments({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(requestParameters, {
    owner: 'acme',
    repo: 'app',
    issue_number: 42,
    page: 1,
    per_page: 100,
    sort: 'created',
    direction: 'desc',
  });
  assert.deepEqual(result, [
    {
      id: 7,
      author: 'dev',
      body: 'I can take this',
      createdAt: '2025-01-01',
      updatedAt: '2025-01-02',
      url: comment.html_url,
    },
  ]);
});

test('forwards requested comment pagination to GitHub', async () => {
  let requestParameters;
  const listComments = async (parameters) => {
    requestParameters = parameters;
    return { data: [] };
  };
  const getComments = createIssueComments({
    rest: { issues: { listComments } },
  });

  await getComments({ owner: 'acme', repo: 'app', number: 42, page: 2, perPage: 25 });
  assert.equal(requestParameters.page, 2);
  assert.equal(requestParameters.per_page, 25);
});

test('forwards pagination and returns comments from the comments endpoint', async (context) => {
  const comments = [{ id: 7, author: 'dev', body: 'I can take this' }];
  let requestParameters;
  const server = await listen(
    createApp({
      getIssueComments: async (parameters) => {
        requestParameters = parameters;
        return comments;
      },
    })
  );
  context.after(() => server.close());
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/issues/acme/app/42/comments?page=2&perPage=25`
  );

  assert.equal(response.status, 200);
  assert.deepEqual(requestParameters, {
    owner: 'acme', repo: 'app', number: 42, page: 2, perPage: 25,
  });
  assert.deepEqual(await response.json(), comments);
});
