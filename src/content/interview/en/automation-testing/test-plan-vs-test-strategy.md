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

A test strategy is how the project tests in general, and it rarely changes. A test plan covers one release: what to test, who, when, and where the risks are.

| | Test strategy | Test plan |
|---|---|---|
| Scope | project, organization | one release, feature |
| Changes | rarely | every release |
| Answers | how to test | what, when, who |

**3 points to say:**

1. The strategy lasts; a plan is per release.
2. The plan prioritizes by risk.
3. State clearly what is not tested.

## 1. Two weeks of testing for four weeks of scope

The release date is fixed, the test team has two weeks, and the feature list holds enough work for four. The strategy has already settled which test levels the project uses, what is automated and which environments to run on, so none of that is up for debate. The plan deals with this release, and here that means choosing what gets tested first.

Score each feature as likelihood of failure × damage when it fails. Payments, permissions and customer data get deep testing; the about page only needs a smoke test. Whatever won't fit goes into the plan in plain words, so the PO can read it and decide whether to accept the risk.

## 2. What the plan has to say

For a sprint, one page is about right:

- Scope: what is tested and what isn't.
- Main risks and how to reduce them.
- Environments, data, people, schedule.
- Conditions for starting and stopping (entry and exit criteria).

The "what isn't tested" line is the one people forget. Without it, when a bug gets out the team argues about whether that area was ever tested.

## Follow-up questions

- **Example exit criteria?** No open critical bugs, key regression passed, remaining risks signed off by the PO.
- **Do agile teams need a test plan?** Yes, but short: one page per sprint or release.
- **Trap:** Boast about a 40-page test plan and expect to be asked who reads it. If nobody does, nobody knows what was left untested until it breaks.
