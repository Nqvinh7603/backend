---
title: "How do you measure and reduce code complexity, and is DRY always right?"
level: mid
access: pro
order: 250
tags: [clean-code, complexity, dry]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [clean-code-naming-and-functions, srp-and-interface-segregation, refactoring-legacy-code-safely]
---

## Short answer

Per Ousterhout, complexity shows up as three symptoms: change amplification (one idea requires edits in many places), cognitive load (you must know a lot to change something), and unknown unknowns (you don't know what to change). As metrics: cyclomatic complexity counts paths (related to the number of tests needed), cognitive complexity measures how hard code is to read (penalizing nesting). DRY applies to duplicated *knowledge*, not code that merely *looks alike*: merging two similar snippets that change for different reasons creates the wrong coupling.

## Deep dive

### Cyclomatic vs cognitive complexity
| | Cyclomatic | Cognitive (SonarSource) |
|---|---|---|
| Measures | Independent paths (+1 per `if`, `case`, `&&`) | Difficulty for a human reader |
| Nesting | Not penalized | Penalty grows with depth |
| Flat 10-case `switch` | 10 | Low (+1) |
| Used for | Minimum number of tests | Review thresholds (Sonar default 15/method) |

Use them as CI signals and to prioritize refactoring (high complexity *and* frequent change in git log — hotspots), not as hard KPIs people game.

### DRY isn't always right
```java
// Two identical validations today
void validateCustomerEmail(String e) { ... }
void validateSupplierEmail(String e) { ... }
```
If customer and supplier email rules are owned by different departments, they'll diverge; merging them early breeds a `boolean isSupplier` parameter and `if`s inside. "Duplication is far cheaper than the wrong abstraction" (Sandi Metz). Practical rule: the rule of three — wait for the third repetition and be sure they share a reason to change before abstracting. In tests, repetition that keeps each test self-explanatory (DAMP) often beats DRY.

### Reducing complexity
*Deep* modules: small interfaces hiding lots of logic; information hiding (changing the DB doesn't leak out); handle errors in one place or define errors out of existence (`remove` on a missing key doesn't throw).

## Tips & follow-ups

- Have a real example of a merge you got wrong and later split.
- Senior angle: metrics are CI warning thresholds, not goals; combine them with change frequency.
- Common follow-up: what's a shallow module? A class/method whose interface is nearly as complex as its implementation (pass-through methods).
- **Common misconception:** "DRY means never having two identical lines." DRY is about each piece of knowledge having a single source.
