---
title: "What is the difference between verification and validation? Are QA, QC and testing the same thing?"
level: junior
access: pro
order: 110
subtopic: manual-basics
tags: [verification, validation, qa, qc, manual-testing]
posts: [lo-trinh-automation-test-java]
related: [black-white-grey-box-testing, test-plan-vs-test-strategy]
quiz:
  question: "A tester reads the spec and points out two conflicting requirements before any code exists. What activity is that?"
  options:
    - "Validation, since it checks the product meets the need"
    - "Verification, since it checks the docs are correct and consistent"
    - "Regression testing"
    - "Exploratory testing"
  answer: 1
  why: "Verification asks 'are we building it right' and includes reviewing documents and code without running the software. Validation asks 'are we building the right thing', usually by running the product with users or acceptance criteria."
  wrong:
    - "Validation needs a product to run and compare with the real need. Here no code exists, only a document review."
    - "Regression reruns tests after a code change to see if old behavior broke. Here there is no code yet."
    - "Exploratory means designing tests while using the software. With no software, there is nothing to explore."
---

## Short answer

Verification asks whether we built what the spec says. Validation asks whether the product is what users need.

| | Verification | Validation |
|---|---|---|
| Question | matches spec? | meets the need? |
| How | review, tests against the spec | UAT, users trying it |
| When | early, once documents exist | once a runnable build exists |

**3 points to say:**

1. Verification can start before any code exists.
2. Validation checks against users.
3. The earlier a defect is found, the cheaper.

## 1. Verification: check documents and code against the spec

Page 3 says customers can return goods within 7 days, and page 12 says 14. A tester spots it and asks, before a line of code is written. That is verification: checking that the documents are correct and consistent. Later on, running tests to compare the code with the spec is verification too.

## 2. Validation: check the product against user needs

Say the PO settles on 7 days from the order date, the devs build exactly that and every test is green. At acceptance, a customer far from the city says delivery takes 6 days, which leaves one day to send the item back. The code matches the spec, but the spec misses the need. Validation catches this kind of mistake, which is why real users have to try the product.

## 3. How QA, QC and testing differ

QA works on the process so fewer defects appear, for instance by having two people read every spec from now on. QC checks the product itself for defects. Testing is part of QC: run a return on day 8 and compare the result with what you expected.

## Follow-up questions

- **What is UAT?** Users or the client accept the product in a near-real environment, which is a form of validation.
- **Why should testers read the spec early?** Fixing one sentence in a document is far cheaper than fixing released code.
- **Trap:** Say that testers wait for a build and you give away requirement review, where defects are cheapest to catch.
