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

**Equivalence partitioning**: split inputs into groups handled the same way and test **one value** per group. **Boundary values**: test **at and just beside the boundaries**.

| Partition (age 18–60) | Representative | Boundary |
|---|---|---|
| Under 18: invalid | 10 | 17 |
| 18–60: valid | 35 | 18, 60 |
| Over 60: invalid | 75 | 61 |

**3 points to say:**

1. One value per partition is enough.
2. Bugs often sit at boundaries (`>` instead of `>=`).
3. Remember wrong-type partitions: empty, letters, negatives.

## 1. Why does it work?

Like testing bath water: you don't try every degree, just cold, warm, hot and the exact point where warm turns hot.

100 age values shrink to about 7 cases and still catch the common bugs.

## 2. Don't forget invalid partitions

- Empty, whitespace, letters `abc`, decimals `18.5`, very large numbers.
- Is the error message correct, and is the entered data kept?

## Follow-up questions

- **Boundaries for strings?** Length: 0, 1, max, max+1 characters.
- **Dates?** End of month, Feb 29, year change, time zones.
- **Trap:** testing only valid values. Real bugs are often bad input the system still accepts.
