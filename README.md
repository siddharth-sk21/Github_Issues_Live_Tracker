# Open-Source Issue Liveness Finder

## Run the API

Install dependencies with `npm install`, then start the server with `npm start`.
The server listens on port `3000` by default; set `PORT` to change it.

`GITHUB_TOKEN` is optional for public issue search, but configuring a GitHub
personal access token through this environment variable increases the API rate
limit. Do not commit the token.

## Search open issues

```text
GET /api/issues/search?keyword=documentation&page=1&perPage=20
```

`keyword` is required. `page` defaults to `1` and `perPage` defaults to `20`;
the API accepts pages from `1` to `1000` and up to `100` results per page. The
response includes GitHub's total result count and normalized issue data.

Run the test suite with `npm test`.
