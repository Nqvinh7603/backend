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

**Black box**: test against the spec without looking at code. **White box**: based on code structure. **Grey box**: test from outside with partial knowledge of the inside (DB, API, logs).

| Type | Knows | Usually done by |
|---|---|---|
| Black box | inputs, outputs | tester |
| White box | code, branches | developer |
| Grey box | architecture, DB, API | technical tester |

**3 points to say:**

1. Black box finds gaps against requirements.
2. White box finds code branches never run.
3. Grey box lets you check results at the source.

## 1. Example

Like checking a coffee machine: press the button and see if the right cup comes out (black box); open the machine and inspect each pipe (white box); press the button and watch the pressure gauge (grey box).

## 2. Matching techniques

- Black box: equivalence partitioning, boundary values, decision tables.
- White box: statement coverage, branch coverage, unit tests.
- Grey box: act in the UI, then check with SQL, read logs, call APIs.

## Follow-up questions

- **Do manual testers need to know code?** Not required, but reading logs, SQL and APIs makes bug reports far more precise.
- **Does 100% coverage mean no bugs?** No; code that ran was not necessarily checked for the right result.
- **Trap:** treating black box as "random testing with no technique". It has clear test design techniques.
