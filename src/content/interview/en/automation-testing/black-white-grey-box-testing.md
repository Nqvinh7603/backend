---
title: "What is the difference between black box, white box and grey box testing?"
level: junior
access: pro
order: 120
subtopic: manual-basics
tags: [black-box, white-box, grey-box, manual-testing]
related: [verification-vs-validation-testing, equivalence-partitioning-boundary-value, sql-for-testers-verify-data]
quiz:
  question: "A tester tests the money transfer screen through the UI, then opens the database to check the transactions table and logs. Which type is it?"
  options:
    - "Black box, since it tests through the UI"
    - "White box, since it reads each line of code"
    - "Unit testing"
    - "Grey box: testing from outside with partial inside knowledge"
  answer: 3
  why: "Grey box combines both: act like a user but use knowledge of the internals (DB, API, logs) to pick test cases and check results. White box relies on code structure, such as branch coverage."
  wrong:
    - "Black box only looks at inputs and outputs from outside. Opening the database and logs already uses inside knowledge."
    - "The tester reads no code here. White box designs tests from code structure, such as covering each branch."
    - "A unit test checks a single function or class in code; it does not go through the real UI and database."
---

## Short answer

Black box tests against the spec without looking at code. White box works from the code's structure. Grey box acts from outside but knows part of the inside, such as the DB, APIs or logs.

| Type | Knows | Usually done by |
|---|---|---|
| Black box | inputs, outputs | tester |
| White box | code, branches | developer |
| Grey box | architecture, DB, API | technical tester |

**3 points to say:**

1. Black box finds gaps against requirements.
2. White box finds code branches never run.
3. Grey box lets you check results at the source.

## 1. One transfer fee bug seen by black, white and grey box

The spec says transfers of 50 million or more cost a 10,000 fee. The code says this:

```java
long fee(long amount) {
    if (amount > 50_000_000) return 10_000;
    return 0;
}
```

A black box tester has only the spec. They transfer exactly 50 million, see a fee of 0 and report a bug.

A developer doing white box testing looks at the `if`, sees two branches and writes two tests: 60 million and 1 million. Both pass, branch coverage is 100%, and the missing `=` is still there.

A grey box tester makes the transfer on screen, then queries the transactions table with SQL. That shows them things the screen doesn't, such as one transfer written as two rows.

## 2. Techniques for black box, white box and grey box

Black box has equivalence partitioning, boundary values and decision tables; a boundary value is what caught the bug above. White box is measured by statement and branch coverage, mostly through unit tests. Grey box takes some SQL, log reading and API calls.

Real projects use all three. Developers cover white box while coding. Testers start with black box and add grey box wherever money and data are involved.

## Follow-up questions

- **Do manual testers need to know code?** It isn't required. Being able to read logs and write a `SELECT` makes bug reports far more precise.
- **Does 100% coverage mean no bugs?** No, as the example shows. Coverage only says the line was run.
- **Trap:** Treat black box as clicking around on a whim and you'll likely miss that exact 50 million.
