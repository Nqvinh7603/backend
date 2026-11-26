---
title: "The PM wants the MVP a month early and the business sees architecture as waste: how do you respond?"
level: senior
access: pro
order: 370
tags: [architecture, trade-off, communication]
posts: [kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [architectural-drivers-nfr, avoid-overengineering-ddd-clean, architecture-rules-enforcement]
---

## Short answer

You can agree, but at least one other driver must give: scope, temporary quality targets, or resources (adding people rarely speeds things up short-term). Present options with clear consequences, state what cannot be cut (security, never losing customer money/data), and record deliberate technical debt with a repayment plan. With the business, talk about architecture in their language: risk, cost of change, and time to deliver future features.

## Deep dive

### Responding to an earlier deadline
1. Rank features by value and cut from the bottom; find the "good enough" version (one payment gateway instead of three, admin via scripts instead of a UI).
2. Lower quality *in a controlled way*: accept a single instance and manual config, but keep backups and basic monitoring.
3. Log the debt in the backlog with impact and a trigger ("before exceeding 1,000 orders/day we must do X").
4. Put options and risks in front of the PM to decide — don't silently cut tests.

### Why the business sees architecture as waste
Architecture's benefits are things that *don't happen* (incidents, rewrites) and arrive late, while its costs show up now. Persuade with:
- Numbers: feature lead time, incident frequency, onboarding time, infrastructure cost.
- Links to their goals: "isolating the payment module lets us add a new gateway in 3 days instead of 3 weeks".
- Incremental work inside feature delivery, not a request for "3 months of refactoring".

### The architect's role in a modern team
Not someone who draws diagrams and hands them down. It's clarifying drivers, offering options and trade-offs, recording decisions (ADRs), coding the riskiest parts, building automated guardrails, and helping the team make good decisions themselves. Architecture is a shared responsibility; the architect makes good decisions easy.

## Tips & follow-ups

- Frame the answer with the scope / time / quality-resources triangle.
- Bring a concrete negotiation you led and its outcome (what was cut, what debt was taken, when it was repaid).
- Senior angle: distinguish deliberate, prudent debt from reckless debt; accept only the former.
- **Common misconception:** "More people means shipping sooner." Brooks's law: adding people to a late project makes it later.
