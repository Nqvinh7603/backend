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

Use a decision table when the result depends on several conditions combined. Use state transition testing for things with a life cycle, and try the forbidden transitions too.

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

## 1. Decision tables for combined conditions

By the table above, a Gold member with a 600,000 order gets 15% off and pays 510,000. The code checks the order first and charges 540,000:

```java
if (total >= 500_000) return 10;
if (gold) return 5;
return 0;
```

A Gold member with a small order gets the right price, and so does a regular customer with a large one. The bug only shows when both conditions hold, and a decision table makes you write that row down.

Two yes/no conditions give 4 rows, three give 8. Drop combinations that can't happen, and merge rows where a condition makes no difference to the result.

## 2. Test forbidden state transitions

The same Cancel button does different things depending on the order's state. Draw the state diagram first, then take cases from its arrows:

- Valid: New → Paid → Shipping → Completed, and New → Cancelled.
- Forbidden: Completed → Cancelled, New → Shipping.
- Repeated: clicking Pay twice.

The forbidden group is the one people forget. Even if the screen hides the Cancel button, call the cancel API directly and check that the server refuses and the order's state stays put.

## Follow-up questions

- **What if there are too many conditions?** Use pairwise testing: it covers every pair of values with far fewer cases than trying every combination.
- **Where do you get the list of states?** From the spec. If it's missing there, ask a developer for the status enum in the code and the column in the DB.
- **Trap:** Test only the happy path and nobody learns that unpaid orders can ship until accounting reconciles the books.
