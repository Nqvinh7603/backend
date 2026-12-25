---
title: "The PM wants the MVP a month early and the business sees architecture as waste: how do you respond?"
level: senior
access: pro_only
order: 540
subtopic: estimation
tier: extended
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
  wrong:
    - "The interviewer hears you hiding risk: the PM thinks quality is intact while tests were cut."
    - "It sounds like you put architecture above the business goal and give the PM nothing to choose from."
    - "A month of overtime is not sustainable and breeds bugs. It also shows you avoiding the scope negotiation."
---

## Short answer

Shipping earlier **is possible, but something else has to give**: scope, temporary quality or resources. Offer **options with clear consequences** for the PM to choose.

```mermaid
flowchart TD
  Y["PM wants one month earlier"] --> S["Cut scope from the bottom"]
  S --> Q["Lower quality, under control"]
  Q --> N["Keep: security, money, data"]
  N --> D["Log tech debt, with deadline"]
  D --> P["PM picks an option"]
```

**3 points to say:**

1. Earlier means trading something else.
2. Some things are never cut.
3. The PM chooses, seeing the consequences.

## 1. How do you open?

Like renovating a house before the holidays: to finish early you drop some items, patch a few spots, or hire more builders; you can't keep every item and finish early with nobody paying.

Don't say "no", and don't quietly cut tests. Ask first: **why earlier** (a trade fair, a big customer, a competitor)? That reason decides what to cut.

## 2. How do you present options?

- **A. Cut scope**: drop reports and the admin screen, do them by hand for now; meets the date.
- **B. Controlled lower quality**: run on one server, no autoscaling yet; log it as tech debt with a payback date.
- **C. Add people**: only helps if the work splits and someone knows the codebase.

**Never cut**: security, correctness of money, the ability to back up data.

## 3. How do you talk about architecture?

Don't say "clean architecture", say **the consequence**: "skip this and a second payment method takes 3 weeks instead of 3 days". Record the decision with a review date.

## Follow-up questions

- **The PM picks the option you think is risky?** State the risk in writing, then fully commit to the decision.
- **Tech debt that never gets repaid?** Put it on the roadmap with a date, not in an endless backlog.
- **Trap:** agreeing to keep full scope, then making the team work overtime or quietly dropping tests.
