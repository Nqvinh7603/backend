---
title: "How do you keep code review from becoming a bottleneck or a fight about formatting?"
level: senior
access: pro
order: 30
tags: [code-review, ci, team-process]
posts: [code-review-hieu-qua]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for]
---

## Short answer

Three levers: small PRs, a measured response-time target, and automating everything a machine can check. When a reviewer leaves 30 comments about naming and formatting, I don't argue each one; I move those rules into CI and get the team to agree that pure taste comments are non-blocking NITs.

## Deep dive

### Story (STAR)
- **Situation**: PRs waited 2–3 days on average, reviews were dominated by formatting, and devs started batching big PRs "to avoid waiting".
- **Task**: cut waiting time without lowering quality.
- **Action**: measured time from PR open to first review; set a target of a few hours, at most one working day; moved formatting and lint into CI; added CODEOWNERS to spread reviews; encouraged PRs under 400 lines.
- **Result**: time to first review dropped from ~2 days to under 1 day, and formatting comments almost disappeared.

### Rules to put in CI for a Spring Boot codebase
- Formatting: Spotless (google-java-format / palantir), failing the build if unformatted.
- Lint and static analysis: Checkstyle, SpotBugs, Error Prone, a SonarQube quality gate.
- Tests: unit + integration with Testcontainers; diff coverage on new code rather than forcing a global number.
- Security: dependency scanning (OWASP Dependency-Check, Dependabot/Renovate), secret scanning (gitleaks).
- Architecture: ArchUnit, e.g. controllers never call repositories directly, the domain doesn't depend on Spring.

### Sample phrasing
"I suggest we let the tooling handle formatting. Any remaining taste comments I'll mark as NIT and you decide. Blocking comments are only for correctness, security and standards we've agreed on."

## Tips & follow-ups

- Follow-up: "What if the team has only one senior?" → spread reviews to mids, have the senior review design and high-risk areas, and pair on large changes.
- Senior signal: show before/after numbers, proving you fixed the process rather than one person.
- **Common misconception:** requiring two approvals on every PR is safer. It usually just doubles the wait; reserve it for high-risk areas.
