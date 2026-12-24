---
title: "What is the difference between smoke, sanity and regression testing?"
level: junior
access: pro
order: 130
subtopic: manual-basics
tags: [smoke-test, sanity-test, regression-test, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [bug-life-cycle-severity-priority, when-to-automate-vs-manual-testing, selenium-headless-ci-github-actions]
quiz:
  question: "A new build just landed on staging. What should you do first before detailed testing?"
  options:
    - "Smoke test a few main flows to see if the build is usable"
    - "Run the full 2,000-case regression suite"
    - "Do exploratory testing all day"
    - "Performance test"
  answer: 0
  why: "A smoke test quickly answers 'is this build worth testing further': log in, open the main page, the purchase flow. If it fails here, send the build back right away instead of wasting time on regression."
  wrong:
    - "If login is broken, 2,000 cases fail in bulk and hours are wasted. Regression runs after the smoke test passes."
    - "A whole day to learn whether the build is usable is too slow. Exploratory fits once the build is stable."
    - "Performance numbers mean nothing on a build whose functions are not yet known to work."
---

## Short answer

**Smoke**: quickly check main flows to see if the build is worth testing further. **Sanity**: a narrow check around what was just fixed. **Regression**: a broad rerun to make sure existing features didn't break.

| Type | Scope | When |
|---|---|---|
| Smoke | wide, shallow | every new build |
| Sanity | narrow, deep | after a bug fix |
| Regression | wide, deep | before release |

**3 points to say:**

1. If smoke fails, reject the build at once.
2. Sanity confirms the fix makes sense.
3. Regression is the top candidate for automation.

## 1. Example

Fixing a car: does the engine start (smoke); do the newly replaced brakes work (sanity); drive a lap checking lights, horn and air conditioning (regression).

## 2. In a sprint

- Every staging deploy: a 10–15 minute smoke test, ideally automated.
- Dev says a bug is fixed: re-test the bug and run sanity around it.
- Before release: regression, with repetitive parts automated and the rest manual by risk.

## Follow-up questions

- **Re-test vs regression?** Re-test checks the fixed bug itself; regression checks that other parts weren't broken.
- **Regression too long?** Pick by risk: changed code areas, money features, automate the repetitive parts.
- **Trap:** treating smoke and sanity as the same. Smoke is shallow and wide; sanity is narrow and focused on the change.
