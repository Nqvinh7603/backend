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

**Verification**: are we building it **right** (matches the spec), including reviews of docs and code. **Validation**: are we building the **right thing** users need, checked by running the real product.

| | Verification | Validation |
|---|---|---|
| Question | matches spec? | meets the need? |
| How | review, walkthrough | run tests, UAT |
| When | early, before running | once a runnable build exists |

**3 points to say:**

1. Verification doesn't need running software.
2. Validation checks against users.
3. The earlier a defect is found, the cheaper.

## 1. Example

Ordering a tailored shirt: checking the measurements on the order slip is verification; the customer trying it on and liking it is validation. A shirt that matches the measurements but the customer can't wear is still a failure.

## 2. QA, QC, testing

- **QA**: improves the **process** so fewer defects happen (reviews, checklists, definition of done).
- **QC**: checks the **product** to find defects.
- **Testing**: part of QC, running the product and comparing results with expectations.

## Follow-up questions

- **What is UAT?** Users or the client accept the product in a near-real environment: a form of validation.
- **Why should testers read the spec early?** Fixing one sentence in a document is far cheaper than fixing released code.
- **Trap:** "Testers only work once there is a build." Early requirement review is where testers catch defects most cheaply.
