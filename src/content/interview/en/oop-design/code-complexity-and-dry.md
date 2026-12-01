---
title: "How do you measure and reduce code complexity, and is DRY always right?"
level: mid
access: pro
order: 620
subtopic: clean-code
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
---

## Short answer

Complexity shows up as three symptoms: **change amplification**, **cognitive load**, **unknown unknowns** (Ousterhout). **DRY is about duplicated knowledge**, not code that merely **looks alike**.

```mermaid
flowchart TD
  D["Two similar code blocks"] --> Q["Change for the<br/>same reason?"]
  Q -->|"Yes: same knowledge"| G["Merge them, DRY"]
  Q -->|"No"| K["Keep the duplication"]
```

**3 points to say:**

1. Three symptoms: **change amplification** (one idea, many edits), **cognitive load**, **unknown unknowns** (not knowing where to change).
2. **Cyclomatic** counts paths (tests needed); **cognitive** measures how hard it is to read; metrics are signals, weigh them with **change frequency**.
3. Merging code that changes for different reasons creates **wrong coupling**; **duplication is cheaper than the wrong abstraction**.

## 1. How do cyclomatic and cognitive complexity differ?

| Criterion | Cyclomatic | Cognitive (SonarSource) |
|---|---|---|
| Measures | independent paths (+1 per `if`, `case`, `&&`) | how hard it is for a reader |
| Nesting | not penalized | penalty grows with depth |
| A flat 10-case `switch` | 10 | low (+1) |
| Used for | estimating the minimum number of tests | review thresholds (Sonar defaults to 15/function) |

Use them as **signals in CI** and to **prioritize refactoring hotspots** (high complexity **and** frequent changes in git log), not as hard KPIs to game.

## 2. Where does DRY go wrong?

```java
void validateCustomerEmail(String e) { ... }   // identical today
void validateSupplierEmail(String e) { ... }
```

- If customer and supplier email rules **are decided by different departments**, they'll diverge.
- Merging them early yields a `boolean isSupplier` parameter and `if`s inside.
- "Duplication is far cheaper than the wrong abstraction" (Sandi Metz).

## 3. When do you abstract?

- **Rule of three**: wait for the third repetition **and** be sure they change for the same reason.
- **In tests**: repetition that keeps each test self-explanatory (DAMP) is often better than DRY.

## 4. How do you reduce complexity?

- **Deep modules**: small interfaces hiding lots of logic.
- **Information hiding**: a DB change doesn't leak out.
- **Handle errors in one place**, or **define errors out of existence** (`remove` on a missing key doesn't throw).

## Follow-up questions

- **What is a shallow module?** A class/method whose interface is nearly as complex as its implementation (pass-through methods).
- **A real example?** A time you merged wrongly and had to split again, and how you noticed (boolean flags, `if`s by type).
- **Trap:** "DRY means never two identical lines of code." DRY says every piece of knowledge has a single source.
