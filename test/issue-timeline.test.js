import assert from 'node:assert/strict';
import test from 'node:test';
import { createIssueTimeline } from '../src/github/issue-timeline.js';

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
