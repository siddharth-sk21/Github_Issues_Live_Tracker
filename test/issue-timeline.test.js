import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createIssueTimeline } from '../src/github/issue-timeline.js';

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
}

test('forwards timeline pagination to GitHub', async () => {
  let requestParameters;
  const client = {
    rest: { issues: { listEventsForTimeline: async (parameters) => {
      requestParameters = parameters;
      return { data: [] };
    } } },
  };
  await createIssueTimeline(client)({
    owner: 'acme', repo: 'app', number: 42, page: 2, perPage: 25,
  });
  assert.deepEqual(requestParameters, {
    owner: 'acme', repo: 'app', issue_number: 42, page: 2, per_page: 25,
  });
});

test('normalizes cross-referenced events to useful linked-issue evidence', async () => {
  const event = {
    actor: { login: 'sameerihs', avatar_url: 'https://example.com/avatar' },
    created_at: '2026-11-09T13:39:57Z',
    event: 'cross-referenced',
    source: { type: 'issue', issue: {
      number: 346973, title: 'Preserve Git timeline page boundary diffs',
      state: 'open', html_url: 'https://github.com/microsoft/vscode/pull/346973',
      pull_request: { html_url: 'https://github.com/microsoft/vscode/pull/346973', merged_at: null },
    } },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'microsoft', repo: 'vscode', number: 346971 });

  assert.deepEqual(result, [{
    event: 'cross-referenced', createdAt: event.created_at, actor: 'sameerihs',
    linkedIssue: { number: 346973, title: event.source.issue.title, state: 'open', url: event.source.issue.html_url, pullRequestUrl: event.source.issue.pull_request.html_url, mergedAt: null },
  }]);
});

test('normalizes assigned events to actor and assignee logins', async () => {
  const event = {
    event: 'assigned', created_at: '2026-11-09T13:39:57Z',
    actor: { login: 'maintainer', avatar_url: 'https://example.com/avatar' },
    assignee: { login: 'contributor', avatar_url: 'https://example.com/avatar' },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'assigned', createdAt: event.created_at, actor: 'maintainer', assignee: 'contributor' }]);
});

test('normalizes unassigned events to actor and assignee logins', async () => {
  const event = {
    event: 'unassigned', created_at: '2026-11-10T09:30:00Z',
    actor: { login: 'maintainer' }, assignee: { login: 'contributor' },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'unassigned', createdAt: event.created_at, actor: 'maintainer', assignee: 'contributor' }]);
});

test('normalizes closed events with their state reason', async () => {
  const event = {
    event: 'closed', created_at: '2026-11-11T09:30:00Z',
    actor: { login: 'maintainer' }, state_reason: 'completed',
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'closed', createdAt: event.created_at, actor: 'maintainer', stateReason: 'completed' }]);
});

test('normalizes reopened events to actor and timestamp', async () => {
  const event = {
    event: 'reopened', created_at: '2026-11-12T09:30:00Z',
    actor: { login: 'maintainer', avatar_url: 'https://example.com/avatar' },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'reopened', createdAt: event.created_at, actor: 'maintainer' }]);
});

test('normalizes labeled events to the label name', async () => {
  const event = {
    event: 'labeled', created_at: '2026-11-13T09:30:00Z',
    actor: { login: 'maintainer' }, label: { name: 'good first issue', color: '7057ff' },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'labeled', createdAt: event.created_at, actor: 'maintainer', label: 'good first issue' }]);
});

test('normalizes unlabeled events to the label name', async () => {
  const event = {
    event: 'unlabeled', created_at: '2026-11-14T09:30:00Z',
    actor: { login: 'maintainer' }, label: { name: 'good first issue' },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'unlabeled', createdAt: event.created_at, actor: 'maintainer', label: 'good first issue' }]);
});

test('reduces unsupported events to generic timeline evidence', async () => {
  const event = {
    event: 'milestoned', created_at: '2026-11-15T09:30:00Z',
    actor: { login: 'maintainer', avatar_url: 'https://example.com/avatar' },
    milestone: { title: 'v2', creator: { login: 'other-user' } },
  };
  const client = {
    rest: { issues: { listEventsForTimeline: async () => ({ data: [event] }) } },
  };
  const result = await createIssueTimeline(client)({ owner: 'acme', repo: 'app', number: 42 });
  assert.deepEqual(result, [{ event: 'milestoned', createdAt: event.created_at, actor: 'maintainer' }]);
});

test('forwards pagination and returns events from the timeline endpoint', async (context) => {
  const events = [{ event: 'assigned', actor: 'maintainer', assignee: 'contributor' }];
  let parameters;
  const server = await listen(createApp({
    getIssueTimeline: async (input) => { parameters = input; return events; },
  }));
  context.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/issues/acme/app/42/timeline?page=2&perPage=25`);
  assert.equal(response.status, 200);
  assert.deepEqual(parameters, { owner: 'acme', repo: 'app', number: 42, page: 2, perPage: 25 });
  assert.deepEqual(await response.json(), events);
});

test('rejects invalid issue parameters before fetching timeline', async (context) => {
  let called = false;
  const server = await listen(createApp({ getIssueTimeline: async () => { called = true; } }));
  context.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/issues/bad%20owner/app/42/timeline`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'INVALID_ISSUE_PARAMETERS');
  assert.equal(called, false);
});

test('rejects invalid pagination before fetching timeline', async (context) => {
  let called = false;
  const server = await listen(createApp({ getIssueTimeline: async () => { called = true; } }));
  context.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/issues/acme/app/42/timeline?page=0`);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'INVALID_TIMELINE_PAGINATION');
  assert.equal(called, false);
});

test('uses shared rate-limit handling for timeline failures', async (context) => {
  const error = new Error('API rate limit exceeded');
  error.status = 403;
  error.response = { headers: { 'x-ratelimit-remaining': '0', 'retry-after': '30' } };
  const server = await listen(createApp({ getIssueTimeline: async () => { throw error; } }));
  context.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/issues/acme/app/42/timeline`);
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'GITHUB_RATE_LIMITED');
  assert.equal(body.error.retryAfter, '30');
});
