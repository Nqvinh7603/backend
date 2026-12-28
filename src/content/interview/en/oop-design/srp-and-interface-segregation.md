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

A responsibility is one reason to change, tied to one group of people who ask for changes (an actor), such as accounting or HR. SRP splits classes by actor. ISP splits interfaces so callers only see the methods they need.

```mermaid
flowchart TD
  K["Accounting"] -->|"calculatePay"| E["Employee"]
  N["HR"] -->|"reportHours"| E
  D["DBA"] -->|"save"| E
  E -->|"split by actor"| S["Three separate classes"]
```

**3 points to say:**

1. Count actors rather than methods.
2. SRP splits classes by source of change.
3. ISP splits interfaces by caller.

## 1. A class serving two actors: a change for one breaks the other

```java
class Employee {
    Money calculatePay() {}     // accounting
    Duration reportHours() {}   // HR
    void save() {}              // DBA
}
```

Suppose the first two methods both call a private `regularHours()`. Accounting asks you to leave overtime out, you edit `regularHours()`, and payroll is right. But HR's report changes too: someone who worked 48 hours now shows 40.

Accounting and HR are two actors, so this class has two reasons to change. Put pay and reporting in separate classes and a request from one side no longer touches the other.

## 2. Find SRP violations with `git log`

If one file keeps being edited by tickets from unrelated business areas, it serves several actors. A few other signs:

- The constructor takes 8–10 beans, and imports mix JPA, SMTP and PDF.
- The name doesn't say what the class does: `OrderManager`, `XxxHelper`, `Utils`.
- Testing one pricing rule means mocking the mail sender.

## 3. ISP: `ReportService` takes only the order-reading interface

```java
interface OrderReader { Optional<Order> find(OrderId id); }
interface OrderWriter { void save(Order o); }
class ReportService { ReportService(OrderReader reader) { ... } }   // sees only reads
```

A repository can follow SRP and still expose 40 methods when each caller uses 2. ISP deals with that: there is still one implementing class, but it implements both interfaces. `ReportService` can't call `save()` by mistake, and its test mock has a single method.

## Follow-up questions

- **Is one method per class a good idea?** No, related logic gets spread over many files and is hard to read.
- **How does an ISP violation show up?** A class has to implement a method it doesn't support, then throws `UnsupportedOperationException`.
- **Trap:** Define SRP as "a class does one thing" and the next question is what one thing means. Answer with the actor: whose request makes this class change.
