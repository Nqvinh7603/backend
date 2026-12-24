---
title: "What is the difference between a test plan and a test strategy, and what should a release test plan contain?"
level: senior
access: pro
order: 630
subtopic: strategy
tags: [test-plan, test-strategy, risk-based-testing]
related: [when-to-automate-vs-manual-testing, verification-vs-validation-testing, maintainable-automation-framework-design]
quiz:
  question: "A release has 2 weeks of testing but enough scope for 4. How should the test plan handle it?"
  options:
    - "Test every feature evenly, a little each"
    - "Drop regression and test only new features"
    - "Ask to delay the release without naming specific risks"
    - "Prioritize by risk, state what is not tested, and let the PO accept the risk"
  answer: 3
  why: "Risk-based testing: test deeply where failure is costly (payments, data) and state what is not covered. Accepting the risk is the call of the PO or product owner, with transparent information from testers."
  wrong:
    - "Spreading evenly means high-risk areas like payment get the same shallow testing as minor ones."
    - "New features often break old ones. Dropping all regression removes the very net that catches that."
    - "Without specific risks the decision maker has no basis to delay, and the request is easily dismissed."
---

## Short answer

**Test strategy**: the overall approach, rarely changed (test levels, automation, environments). **Test plan**: the plan for **one release**: scope, people, schedule, risks.

| | Test strategy | Test plan |
|---|---|---|
| Scope | project, organization | one release, feature |
| Changes | rarely | every release |
| Answers | how to test | what, when, who |

**3 points to say:**

1. Strategy is the rules of the game; the plan is the match.
2. The plan prioritizes by risk.
3. State clearly what is not tested.

## 1. A lean test plan

Like a trip plan: destination, dates, who drives, backup gear; "always take the highway, rest every 2 hours" is the strategy.

- Scope in and out.
- Key risks and mitigations.
- Environments, data, people, schedule.
- Entry and exit criteria.

## 2. Risk-based priority

Risk = likelihood of failure × damage when it fails. Payments, permissions, customer data: test deeply. The about page: smoke is enough.

## Follow-up questions

- **Example exit criteria?** No open critical bugs, key regression passed, remaining risks signed off by the PO.
- **Do agile teams need a test plan?** Yes, but short: one page per sprint or release.
- **Trap:** a 40-page test plan nobody reads. The value is in scope and risk, not length.
