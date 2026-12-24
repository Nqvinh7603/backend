---
title: "When do you use decision tables and state transition testing to design test cases?"
level: mid
access: pro
order: 220
subtopic: test-design
tags: [decision-table, state-transition, test-design, manual-testing]
related: [equivalence-partitioning-boundary-value, exploratory-testing-sessions]
quiz:
  question: "An order has states New, Paid, Shipping, Completed, Cancelled. Which test case is most easily missed if you only test the happy path?"
  options:
    - "Illegal transitions, e.g. cancelling a completed order or shipping an unpaid one"
    - "Creating a new order"
    - "Paying a new order"
    - "Completing a shipping order"
  answer: 0
  why: "The happy path only follows valid transitions. State transition testing also tries forbidden transitions, where business holes hide, such as wrong refunds or shipping before payment."
  wrong:
    - "Creating an order is the first step of the happy path; every test goes through it, so it is hard to miss."
    - "New to Paid is a legal transition right on the happy path, so it is already tested."
    - "Shipping to Completed is the last step of the happy path, so it is already covered."
---

## Short answer

**Decision tables** fit logic with **several combined conditions**. **State transition** fits objects with a **life cycle**: test both valid and **forbidden** transitions.

| Gold member | Order 500k+ | Discount |
|---|---|---|
| Yes | Yes | 15% |
| Yes | No | 5% |
| No | Yes | 10% |
| No | No | 0% |

**3 points to say:**

1. One test case per condition combination.
2. Draw the state diagram before writing cases.
3. Forbidden transitions are test cases too.

## 1. Decision tables

Like a cinema price table: adult or child, weekday or weekend; each cell has a price. 2 conditions give 4 combinations, 3 give 8. Drop combinations that can't happen; merge conditions that don't change the result.

## 2. State transitions

For an order, list:

- Valid: New → Paid → Shipping → Completed; New → Cancelled.
- Forbidden: Completed → Cancelled, New → Shipping.
- Repeats: clicking Pay twice.

## Follow-up questions

- **Too many conditions?** Use pairwise testing: cover every pair of values with far fewer cases.
- **Where do states come from?** The spec, or ask devs for the status enum in code and the DB.
- **Trap:** testing only the happy path. Money bugs often sit in transitions that should have been blocked.
