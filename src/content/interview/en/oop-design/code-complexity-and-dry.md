---
title: "How do you measure and reduce code complexity, and is DRY always right?"
level: mid
access: pro
order: 620
subtopic: clean-code
tier: extended
tags: [clean-code, complexity, dry]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [clean-code-naming-and-functions, srp-and-interface-segregation, refactoring-legacy-code-safely]
quiz:
  question: "Validation for placing orders and for refunds looks identical, but the rules are owned by two different teams. What should you do?"
  options:
    - "Merge them into one shared function right away, per DRY"
    - "Merge them and add a boolean flag for later differences"
    - "Keep them separate: they change for different reasons, merging is false coupling"
    - "Move both into a parent class and share them via inheritance"
  answer: 2
  why: "DRY is about duplicated knowledge, not code that merely looks alike. Merging code that changes for different reasons creates false coupling; duplication is cheaper than the wrong abstraction."
  wrong:
    - "DRY is about duplicated knowledge. These two rules belong to two teams and only happen to match today."
    - "A boolean flag shows the two flows already differ; each rule change by one team adds another branch."
    - "Inheritance couples them even more tightly: changing the parent for one team changes the other's behaviour too."
---

## Short answer

Code is complex when **one change touches many places**, you **must keep too much in your head**, or you **don't know where to change it**. **DRY is about duplicated knowledge**, not code that merely **looks alike**.

```mermaid
flowchart TD
  D["Two similar code blocks"] --> Q["Change for the<br/>same reason?"]
  Q -->|"Yes: same knowledge"| G["Merge them, DRY"]
  Q -->|"No"| K["Keep the duplication"]
```

**3 points to say:**

1. Measure with cyclomatic and cognitive complexity.
2. Merge only code that changes for the same reason.
3. Duplication is cheaper than the wrong abstraction.

## 1. How do you measure complexity?

| Metric | Measures | Used for |
|---|---|---|
| Cyclomatic | branches (+1 per `if`, `case`, `&&`) | estimating how many tests you need |
| Cognitive | how hard it is to read, penalises nesting | review threshold (Sonar defaults to 15 per method) |

Refactor first where code is **both complex and often changed** (check the commit history); don't turn the metric into a KPI.

## 2. Where does DRY go wrong?

Like two kids in the same school uniform: they look alike but are two people who will grow apart.

```java
void validateCustomerEmail(String e) { ... }   // identical today
void validateSupplierEmail(String e) { ... }   // but decided by two different departments
```

Merging early breeds a `boolean isSupplier` parameter and `if`s inside: the wrong coupling.

## 3. When should you merge?

- **Rule of three**: wait for the third copy **and** be sure they change for the same reason.
- **In tests**: repeating so each test reads on its own is usually better than DRY.

## Follow-up questions

- **Signs of a wrong merge?** Boolean flags passed in, more and more `if`s on the type.
- **How do you reduce complexity?** Modules with small interfaces hiding a lot of logic; handle errors in one place.
- **Trap:** "DRY means no two lines of code are ever alike." DRY says each piece of knowledge has a single source.
