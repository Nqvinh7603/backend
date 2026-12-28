---
title: "What are equivalence partitioning and boundary value analysis? How do you apply them to an age field?"
level: junior
access: pro
order: 210
subtopic: test-design
tags: [equivalence-partitioning, boundary-value-analysis, test-design, manual-testing]
related: [decision-table-state-transition-testing, black-white-grey-box-testing]
quiz:
  question: "An age field accepts 18 to 60 (integers). Which set of boundary values is most complete?"
  options:
    - "18 and 60"
    - "25, 40, 55"
    - "0, 100, -1"
    - "17, 18, 60, 61"
  answer: 3
  why: "Bugs often sit at boundaries, e.g. writing > instead of >=. Boundary values test right at and just outside each boundary: 17, 18, 60, 61. Middle values are already covered by equivalence partitioning."
  wrong:
    - "These only check the valid values on the boundary. Without 17 and 61 you do not know if values just outside are wrongly accepted."
    - "All three sit in the middle of the valid range; they are equivalence-partition values and touch no boundary."
    - "All three are invalid and far from the boundaries, so they catch no bug at 17, 18, 60 or 61."
---

## Short answer

Equivalence partitioning splits inputs into groups the system handles the same way and tests one value from each. Boundary values test right at each boundary and just outside it.

| Partition (age 18–60) | Representative | Boundary |
|---|---|---|
| Under 18: invalid | 10 | 17 |
| 18–60: valid | 35 | 18, 60 |
| Over 60: invalid | 75 | 61 |

**3 points to say:**

1. One value per partition is enough.
2. Bugs often sit at boundaries (`>` instead of `>=`).
3. Remember wrong-type partitions: empty, letters, negatives.

## 1. Boundary values catch a missing `=`

The spec accepts 18 to 60, and the code is missing one `=`:

```java
boolean valid = age > 18 && age <= 60;
```

Try 10, 35 and 75, one value per partition, and all three give the right result. The bug only appears when you enter exactly 18. So after the three representatives, also try 17, 18, 60 and 61.

Suppose the code said `age <= 61`: 60 would still behave, and only 61 would show that the form accepts too much.

## 2. Equivalence partitioning cuts the number of cases

Ages 0 to 100 make 101 numbers. The code handles 25 and 40 the same way, so trying both teaches you nothing new. Three representatives plus four boundary values is 7 cases, enough to catch a comparison mistake at either end.

## 3. Add partitions for wrong input types

Each kind of wrong input is another partition:

- Empty, or only spaces.
- Letters `abc`, negative numbers, decimals like `18.5`.
- Very large numbers, beyond what an `int` can hold.

For each one, check that the message names the right problem and that the other fields keep what was entered.

## Follow-up questions

- **What are the boundaries of a string?** Its length: 0, 1, the maximum, and the maximum plus 1 character.
- **What do you try for dates?** The last day of a month, February 29, the turn of the year and time zone changes.
- **Trap:** Test only valid values and you won't notice the form accepting an age of `-5`, which then goes straight into the DB.
