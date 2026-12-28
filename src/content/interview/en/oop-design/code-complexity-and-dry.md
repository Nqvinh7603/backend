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

Measure how many branches the code has and how hard it is to read, then start with code that is both complex and often changed. DRY applies only when one rule is written in several places.

```mermaid
flowchart TD
  D["Two similar code blocks"] --> Q["Change for the<br/>same reason?"]
  Q -->|"Yes: same knowledge"| G["Merge them, DRY"]
  Q -->|"No"| K["Keep the duplication"]
```

**3 points to say:**

1. Measure with cyclomatic and cognitive complexity.
2. Merge only code that changes for the same reason.
3. Duplicated code is easier to fix than a wrong abstraction.

## 1. How cyclomatic and cognitive score nested `if`s

Three `if` statements in a row have a cyclomatic complexity of 4: start at 1 and add 1 per branch. Nest them inside each other and it is still 4, though the code is much harder to read. Cognitive complexity tells the two apart: 3 points in a row, 1 + 2 + 3 = 6 when nested.

So use cyclomatic to estimate how many tests you need, and cognitive to find methods that are hard to read. Sonar warns by default when a method goes over 15 cognitive points.

## 2. Reduce complexity in the files that change often

A method that scores 30 but hasn't been touched for two years can wait. Use the commit history to find files that score high and keep changing, and work there first. Two common fixes are returning early to cut nesting, and gathering related logic into a class with few public methods.

## 3. Don't merge identical functions owned by different departments

```java
void validateCustomerEmail(String e) { ... }   // identical today
void validateSupplierEmail(String e) { ... }   // but decided by two different departments
```

Once they are merged, purchasing asks that suppliers use a company email. The shared method gains a `boolean isSupplier` parameter and an `if` inside, and every change for one side means retesting the other.

Wait for the third copy (the rule of three), and merge only when you are sure the copies change for the same reason.

## Follow-up questions

- **What are the signs of a wrong merge?** The shared method takes more boolean flags and grows more `if`s on the type of object.
- **Should tests be DRY?** In moderation. Repeating a few lines so that a test can be understood on its own is usually better.
- **Trap:** If you read DRY as a ban on similar code, you end up merging unrelated rules. DRY asks for each rule to be defined in one place.
