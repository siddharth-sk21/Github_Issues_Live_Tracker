# Open-Source Issue Liveness Finder

## Run the API

Install dependencies with `npm install`, then start the server with `npm start`.
The server listens on port `3000` by default; set `PORT` to change it.

`GITHUB_TOKEN` is optional for public issue search, but configuring a GitHub
personal access token through this environment variable increases the API rate
limit. Do not commit the token.

The Gemini readiness guard requires `GOOGLE_CLOUD_PROJECT`,
`GOOGLE_CLOUD_LOCATION`, `GEMINI_MODEL`, `GEMINI_ZDR_CONFIRMED=true`, and
`GEMINI_CACHING_DISABLED=true`. The last two are operator confirmations, not
automated verification of Google Cloud settings; this guard does not make calls.
When connected, the model contract will send only comment indexes and text and
request exact-quote evidence in the three agreed categories, without a verdict.

## Search open issues

```text
GET /api/issues/search?keyword=documentation&page=1&perPage=20
```

`keyword` is required. `page` defaults to `1` and `perPage` defaults to `20`;
the API accepts pages from `1` to `1000` and up to `100` results per page. The
response includes GitHub's total result count and normalized issue data.

## Fetch issue comments

```text
GET /api/issues/{owner}/{repo}/{number}/comments?page=1&perPage=100
```

`page` defaults to `1` and accepts values from `1` to `1000`. `perPage` defaults
to `100` and accepts values from `1` to `100`. The response contains one page of
normalized comments; increase `page` to retrieve subsequent comments.

## Fetch issue timeline

```text
GET /api/issues/{owner}/{repo}/{number}/timeline?page=1&perPage=100
```

Pagination defaults to page `1` and `100` events per page; `page` is limited to
`1000` and `perPage` to `100`. Common event types are normalized; other events
return generic event, timestamp, and actor data. Request later pages as needed.

Run the test suite with `npm test`.
