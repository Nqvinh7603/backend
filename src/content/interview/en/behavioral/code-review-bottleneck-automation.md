---
title: "How do you keep code review from becoming a bottleneck or a fight about formatting?"
level: senior
access: pro
order: 330
subtopic: code-review
tags: [code-review, ci, team-process]
posts: [code-review-hieu-qua]
related: [code-review-purpose-pr-preparation, code-review-what-to-look-for]
quiz:
  question: "The team keeps arguing about formatting and brace placement in code review. How does the page say to handle it?"
  options:
    - "Have a senior settle each formatting comment to end the debate"
    - "Require every comment to be fixed before merge"
    - "Put formatting in CI; taste-only comments are NITs that do not block merge"
    - "Skip code review for every PR under 100 lines"
  answer: 2
  why: "What a machine can check belongs in CI (Spotless), and pure taste is a NIT that does not block merge. Requiring every comment fixed or having someone arbitrate each one only slows review further."
---

## Short answer

Three levers: **small PRs**, **a response-time target that is measured**, and **automating everything a machine can check**. Pure-taste comments are **NITs** that don't block merging, so there is no need to argue each formatting comment.

```mermaid
flowchart TD
  P["PRs wait 2–3 days"] --> M["Measure time to first review"]
  M --> C["Format, lint, ArchUnit in CI"]
  C --> O["CODEOWNERS, PRs under 400 lines"]
  O --> R["First review under 1 day"]
```

**3 points to say:**

1. **Small PRs**, a target of a few hours and at most **one working day** to respond, and **measure** it.
2. Whatever a machine can check goes into **CI**: formatting (Spotless), lint, tests, security scans, architecture (**ArchUnit**).
3. **NITs don't block merging**; block only for correctness, security, shared standards; tell it with **before-and-after numbers**.

## 1. The situation (STAR)

- **Situation**: PRs waited 2–3 days on average, reviews were about formatting, and devs started bundling big PRs to "wait less".
- **Task**: cut the wait without cutting quality.
- **Action**: measured time from PR open to first review; set a target of a few hours, at most one working day; moved format and lint into CI; used **CODEOWNERS** to spread reviewers; encouraged PRs under 400 lines.
- **Result**: time to first review dropped from ~2 days to under 1 day, and formatting comments almost disappeared.

## 2. What rules go into CI (Spring Boot codebase)?

- **Format**: Spotless (google-java-format or palantir), failing the build if unformatted.
- **Static analysis**: Checkstyle, SpotBugs, Error Prone, a SonarQube quality gate.
- **Tests**: unit and integration with Testcontainers; **diff coverage** for new code instead of forcing total coverage.
- **Security**: dependency scanning (OWASP Dependency-Check, Dependabot/Renovate), secret scanning (gitleaks).
- **Architecture**: ArchUnit, e.g. controllers don't call repositories directly, the domain doesn't depend on Spring.

## 3. How do you talk to a picky reviewer?

> "Let's let the machine handle formatting. The remaining taste comments I'll tag as NIT and you decide. Blocking comments are only for correctness, security and agreed standards."

The goal is to fix the **process**, not **a person**.

## Follow-up questions

- **The team has only one senior?** Spread reviews to mids; the senior reviews design and high-risk areas only; pair on big changes.
- **What makes the answer stand out?** Before/after numbers and fixing the process rather than a person.
- **Trap:** "Two approvals on every PR keeps us safe." It usually just doubles the wait; use two approvals for high-risk areas.

::::deep[Measuring review time and choosing tools]
- Metrics worth tracking: time to first review, time from open to merge, number of review rounds, PR size.
- Format: Spotless runs `apply` on the dev machine and `check` in CI, so there's nothing left to argue about.
- Diff coverage focuses on new code; forcing total coverage tends to produce meaningless tests for old code.
- ArchUnit turns architecture conventions into tests that run with the unit tests.
::::
