---
title: "The PM wants the MVP a month early and the business sees architecture as waste: how do you respond?"
level: senior
access: pro
order: 660
subtopic: architecture
tags: [architecture, trade-off, communication]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [functional-vs-non-functional-requirements, avoid-overengineering-ddd-clean, architecture-rules-enforcement]
---

## Short answer

**You can agree, but at least one other thing must change**: scope, temporary quality targets, or resources (adding people rarely speeds things up in the short term). Offer **options with clear consequences**, state **what can't be cut** (security, never losing customer money/data), and **record deliberate technical debt with a repayment plan**. With the business, talk about architecture in **their language**: risk, cost of change, speed of future features.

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

## Summary

- Shipping earlier = changing scope, temporary quality or resources.
- Keep a list of what can't be cut: security, money, data.
- Deliberate technical debt with a repayment deadline.

## Follow-up questions

- **How do you frame the answer?** The scope, time, quality/resources triangle, with a real negotiation example (what was cut, what debt, when it was repaid).
- **Which technical debt is acceptable?** Deliberate, prudent debt; never debt from carelessness.
- **Trap:** "Adding people makes us ship sooner." Brooks's law: adding people to a late project makes it later.
