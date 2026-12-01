---
title: "What is a responsibility in SRP, how do you spot a violation, and how does ISP differ?"
level: mid
access: free
order: 220
subtopic: solid
tags: [solid, srp, isp]
posts: [solid-voi-vi-du-java, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [solid-principles-overview, code-complexity-and-dry]
quiz:
  question: "`Employee` has `calculatePay()` (used by accounting) and `reportHours()` (used by HR). Why does it violate SRP?"
  options:
    - "Because the class has more than one public method"
    - "Because private methods must not be shared by two methods"
    - "Because each method lacks its own interface"
    - "Because two different actors can each be a reason to change it"
  answer: 3
  why: "A responsibility is a reason to change, tied to one actor; here accounting and HR both pull the class into change. Method count is not the test; splitting interfaces by caller is ISP."
---

## Short answer

**A responsibility is a reason to change**, tied to **one actor** (accounting, HR, the DBA); a class breaks SRP when **several actors all need to change it**. **ISP**: **don't force a client to depend on methods it doesn't use**.

```mermaid
flowchart TD
  K["Accounting"] -->|"calculatePay"| E["Employee"]
  N["HR"] -->|"reportHours"| E
  D["DBA"] -->|"save"| E
  E -->|"split by actor"| S["Three separate classes"]
```

**3 points to say:**

1. **Responsibility = reason to change = one actor**; share a helper between two actors and a change for one breaks the other.
2. Warning signs: **git history** changing for many reasons, low cohesion, many dependencies, vague names.
3. **SRP splits classes by source of change**; **ISP splits interfaces by what callers need**.

## 1. What does a multi-actor class look like?

```java
class Employee {                // violation: 3 actors
    Money calculatePay() {}     // accounting (CFO)
    Duration reportHours() {}   // HR (COO)
    void save() {}              // DBA
}
```

If `calculatePay` and `reportHours` share a `regularHours()` helper, accounting changing how hours are counted **breaks HR's report**.

## 2. Which signs reveal an SRP violation?

- **Git history**: the file is edited by tickets from unrelated business areas; frequent merge conflicts.
- **Low cohesion**: method group A uses only fields x, y; group B only z (measured by LCOM).
- **Dependencies**: a constructor injecting 8–10 beans; imports of JPA, SMTP and PDF together.
- **Names**: `OrderManager`, `XxxHelper`, `Utils`, or a class description that needs the word "and".
- **Tests**: testing a pricing rule requires mocking the mail sender.

## 3. What does ISP look like?

```java
interface Printer { void print(); }
interface Scanner { void scan(); }
class SimplePrinter implements Printer { ... }   // not forced to implement scan()
```

A class can satisfy SRP and still **expose too large an interface** (a 40-method repository where each client uses 2). With Spring Data, split **`OrderReader`** for reads and **`OrderWriter`** for writes: clients see only what they need, and test mocks shrink.

## 4. How do SRP and ISP differ?

| Criterion | SRP | ISP |
|---|---|---|
| Viewpoint | the class author | the caller |
| Splits by | source of change (actor) | client needs |
| Unit | class/module | interface |

## Follow-up questions

- **Is one method per class good?** No: too little cohesion is a problem too, scattering related logic.
- **How do ISP violations show up?** Methods throwing `UnsupportedOperationException`, which also signals an LSP violation.
- **SRP at the module level?** Group what changes together (the Common Closure Principle).
- **Trap:** "SRP = a class does exactly one thing." "One thing" is too vague; use the actor/reason-to-change criterion.
