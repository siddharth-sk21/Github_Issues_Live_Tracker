# Engineering Decision Log

## Project: Open-Source Issue Liveness Finder

### 001. Treat issue availability as an evidence question

An open issue or an empty assignee list does not prove availability. Missing,
incomplete, or conflicting evidence must not be presented as certainty; the
product should prefer an **Unknown** result to an unsupported availability
claim.

### 002. Keep search input plain text and filters application-controlled

Users may search with multiple words, but do not expose GitHub's search
qualifiers as user-controlled syntax. Quote individual terms and always apply
the required open-issue and issue-only filters.

### 003. Separate HTTP handling from GitHub API access

Express validates input and shapes HTTP responses. Separate GitHub services
call Octokit and normalize API responses, keeping external API details out of
route handlers.

### 004. Build evidence before classification

The current backend supports global open-issue search and individual issue
details. Classification, history, comments, timeline events, and pull-request
analysis are not implemented; do not infer availability from the current
endpoints alone.
