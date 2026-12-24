---
title: "What is a responsibility in SRP, how do you spot a violation, and how does ISP differ?"
level: mid
access: pro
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
  wrong:
    - "SRP does not count methods. A class with many public methods is fine if they all serve one actor."
    - "Sharing private methods is normal. It is only risky here because two different actors rely on them."
    - "Splitting interfaces by caller is ISP. With more interfaces the class still changes for both accounting and HR."
---

## Short answer

**A responsibility is one reason to change**, tied to **one actor** (accounting, HR). SRP is violated when **several actors must change one class**. **ISP**: don't force clients to depend on methods they don't need.

```mermaid
flowchart TD
  K["Accounting"] -->|"calculatePay"| E["Employee"]
  N["HR"] -->|"reportHours"| E
  D["DBA"] -->|"save"| E
  E -->|"split by actor"| S["Three separate classes"]
```

**3 points to say:**

1. A responsibility is an actor, not a method.
2. SRP splits classes by source of change.
3. ISP splits interfaces by caller.

## 1. How does a class with many actors break?

Like one employee doing both accounting and HR: when the accounting boss changes a process, the HR report drifts too.

```java
class Employee {
    Money calculatePay() {}     // accounting
    Duration reportHours() {}   // HR
    void save() {}              // DBA
}
```

If the first two share `regularHours()`, accounting changing how hours count breaks HR's report.

## 2. Signs of an SRP violation?

- Commit history: the file is changed by tickets from unrelated business areas.
- The constructor injects 8–10 beans; imports mix JPA, SMTP and PDF.
- Vague names: `OrderManager`, `XxxHelper`, `Utils`.
- Testing one pricing rule means mocking the mail sender.

## 3. What does ISP look like?

```java
interface OrderReader { Optional<Order> find(OrderId id); }
interface OrderWriter { void save(Order o); }
class ReportService { ReportService(OrderReader reader) { ... } }   // sees only reads
```

A class can follow SRP yet expose too wide an interface (a 40-method repository where each client uses 2). Splitting keeps clients lean and test mocks small.

## Follow-up questions

- **Is one method per class good?** No: related logic gets scattered and hard to read.
- **How does an ISP violation show up?** Methods throwing `UnsupportedOperationException`.
- **Trap:** "SRP means a class does exactly one thing." "One thing" is too vague; use the actor test.
