---
title: "What is a responsibility in SRP, how do you spot a violation, and how does ISP differ?"
level: mid
access: free
order: 110
tags: [solid, srp, isp]
posts: [solid-voi-vi-du-java, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [solid-principles-overview, code-complexity-and-dry]
---

## Short answer

Per Robert Martin, a "responsibility" is a reason to change, tied to an actor (a group requesting changes): accounting, operations, marketing. A class violates SRP when changes from several different actors all have to edit it. ISP takes the client's view: don't force clients to depend on methods they don't use. SRP splits classes by source of change; ISP splits interfaces by what callers need.

## Deep dive

### Measurable signs of an SRP violation
- **Git history**: the file is edited by tickets from unrelated business areas; frequent merge conflicts.
- **Low cohesion**: method group A only uses fields x, y; group B only uses z — two classes glued together (measured by LCOM).
- **Dependencies**: the constructor injects 8–10 beans; imports mix JPA, SMTP and PDF.
- **Naming**: `OrderManager`, `XxxHelper`, `Utils`, or a description that needs the word "and".
- **Tests**: testing a pricing rule requires mocking the mail sender.

```java
class Employee {               // violation: 3 actors
    Money calculatePay() {}     // accounting (CFO)
    Duration reportHours() {}   // HR (COO)
    void save() {}              // DBA
}
```
If `calculatePay` and `reportHours` share a `regularHours()` helper, accounting changing how hours are computed silently breaks HR's report.

### ISP
```java
interface Printer { void print(); }
interface Scanner { void scan(); }
class SimplePrinter implements Printer { ... }   // not forced to implement scan()
```
A class can satisfy SRP yet still expose an interface too wide for its clients (a 40-method repository where each client uses 2). With Spring Data, splitting an `OrderReader` for the read side and an `OrderWriter` for the write side lets each client see only what it needs, and mocks in tests shrink.

## Tips & follow-ups

- Don't split into "one method per class": too-low cohesion scatters related logic and is a problem too.
- ISP violations often surface as methods throwing `UnsupportedOperationException` — also an LSP smell.
- Senior angle: SRP applies at module/service level too — group things that change together (Common Closure Principle).
- **Common misconception:** "SRP = a class does exactly one thing." "One thing" is too vague; use the actor / reason-to-change test.
