import assert from 'node:assert/strict';
import test from 'node:test';
import { createIssueComments } from '../src/github/issue-comments.js';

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
