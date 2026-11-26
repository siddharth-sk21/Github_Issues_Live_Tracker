
# Engineering Decision Log

## Project: Open-Source Issue Liveness Finder

This document records significant engineering
decisions made during project development.

---

## Decision 001: Validate before implementation

**Problem**

GitHub's good-first-issue labels and open/closed
status do not reliably indicate whether an issue
is actually available.

**Initial approach**

Manually verify five representative cases from
the existing 50-issue audit.

**Alternatives**

- Start implementing immediately.
- Audit all 50 issues manually.
- Verify five representative cases first.

**Decision**

Verify five representative cases before building
the application.

**Reasoning**

Avoid investing development time in an
unvalidated problem.

**Risks**

Five cases are insufficient to establish
statistical accuracy.

**Verification**

Compare manually verified evidence against
script-generated observations.

**Status:** Pending
