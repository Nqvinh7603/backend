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

Smoke tells you whether a build is worth testing further. Sanity checks closely around a fix. Regression reruns a broad set to make sure old features still work.

| Type | Scope | When |
|---|---|---|
| Smoke | wide, shallow | every new build |
| Sanity | narrow, deep | after a bug fix |
| Regression | wide, deep | before release |

**3 points to say:**

1. If smoke fails, reject the build at once.
2. Sanity confirms the fix makes sense.
3. Regression is the top candidate for automation.

## 1. A new build where login returns 500

The tester opens staging after this morning's deploy, clicks log in and gets a 500. The smoke test stops there and the build goes back to the devs. Running 2,000 regression cases now would only burn hours, since every case that needs a login would fail.

Smoke covers a few main flows, such as logging in, opening the home page and buying one item. Keep it to 10 or 15 minutes and let a machine run it after every deploy.

## 2. A dev says the discount bug is fixed

First repeat the exact steps from the bug report, which is called a re-test. Once the bug is gone, do sanity around it: try an expired code, click apply twice, remove the code and see whether the total goes back. Only the discount feature is in scope, but you test it closely.

## 3. Before release, check what nobody touched

A change to how discounts are calculated can break invoices or refunds. Regression exists to catch that kind of knock-on damage. These cases repeat every release, so automate them first.

## Follow-up questions

- **Re-test vs regression?** Re-test checks the fixed bug itself; regression checks that other parts weren't broken.
- **Regression too long?** Pick by risk: recently changed code and anything involving money run first, and the repetitive parts get automated.
- **Trap:** Many people treat smoke and sanity as one thing. The fix then only gets a quick pass with the main flows, and bugs right next to it slip through.
