---
title: "The PM wants the MVP a month early and the business sees architecture as waste: how do you respond?"
level: senior
access: pro
order: 530
subtopic: estimation
tags: [architecture, trade-off, communication]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [functional-vs-non-functional-requirements, avoid-overengineering-ddd-clean, architecture-rules-enforcement]
quiz:
  question: "The PM wants the MVP a month earlier and sees architecture as wasted cost. Which answer does the page recommend?"
  options:
    - "Offer options that trade scope or resources, with risks, and let the PM choose"
    - "Agree, then quietly cut some tests to hit the date"
    - "Refuse, because the architecture is not ready for an MVP"
    - "Agree, and have the team work overtime to keep full scope"
  answer: 0
  why: "Shipping earlier means trading something else, and the PM decides once the consequences are clear. Quietly cutting tests hides risk from the decision maker; a flat refusal offers no options."
---

## Short answer

Shipping earlier **is possible, but something else has to give**: scope, temporary quality, or resources. Offer **options with clear consequences**, protect **what must not be cut**, and talk about architecture in **business terms**: risk, cost of change, future feature speed.

```mermaid
flowchart TD
  Y["PM wants one month earlier"] --> S["Cut scope from the bottom"]
  S --> Q["Lower quality, under control"]
  Q --> N["Keep: security, money, data"]
  N --> D["Log tech debt, with deadline"]
  D --> P["PM picks an option"]
```

**3 points to say:**

1. Earlier = **trade scope, temporary quality or resources**; give the options and risks so **the PM decides**, never silently cut tests.
2. Keep a **must-not-cut** list: security, customers' money and data.
3. **Deliberate tech debt** with a payback trigger ("before we pass 1,000 orders/day"); explain architecture as **risk and cost of change**.

## 1. What steps do you take on a request to ship earlier?

1. **Cut scope**: rank features by value and cut from the bottom; find a "good enough" version (one payment gateway instead of three).
2. **Lower quality in a controlled way**: accept a single instance and manual configuration, but **keep backups and basic monitoring**.
3. **Record the technical debt** in the backlog with impact and a deadline ("must do X before passing 1,000 orders/day").
4. **Give the PM the options and risks to decide**: never quietly cut tests.

## 2. What does a sample answer sound like?

> "We can ship a month earlier if we drop the two secondary payment gateways and do admin through scripts. We'll still keep tests for the payment flow and DB backups, because mistakes there lose customers' money. We'll log this debt and it has to be paid before we pass 1,000 orders a day. Which option would you like?"

## 3. Why does the business see architecture as overhead?

Architecture's benefits are **things that don't happen** (incidents, rewrites) and **arrive late**, while its costs are visible now. Persuade with:
- **Numbers**: feature lead time, incident frequency, onboarding time, infrastructure cost.
- **Their goals**: "splitting out the payment module lets us add a new gateway in 3 days instead of 3 weeks".
- **Incremental work within feature delivery**, not a request for "3 months of refactoring".

## 4. What does an architect do in a modern team?

Not someone who draws diagrams and hands them down, but someone who clarifies drivers, presents options and trade-offs, records decisions (ADRs), writes code in the riskiest parts, builds automated guardrails, and helps the team make good decisions on its own.

## Follow-up questions

- **How do you frame the answer?** The scope, time, quality/resources triangle, with a real negotiation example (what was cut, what debt, when it was repaid).
- **Which technical debt is acceptable?** Deliberate, prudent debt; never debt from carelessness.
- **Trap:** "Adding people makes us ship sooner." Brooks's law: adding people to a late project makes it later.
