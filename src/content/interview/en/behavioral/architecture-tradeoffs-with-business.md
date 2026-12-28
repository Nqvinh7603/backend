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
  question: "The PM wants the MVP a month earlier and sees architecture as wasted cost. Which answer is best?"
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

Shipping earlier is possible, but something has to be traded for it: scope, temporary quality or resources. Offer a few options with their consequences and let the PM choose.

```mermaid
flowchart TD
  Y["PM wants one month earlier"] --> S["Cut scope from the bottom"]
  S --> Q["Lower quality, under control"]
  Q --> N["Keep: security, money, data"]
  N --> D["Log tech debt, with deadline"]
  D --> P["PM picks an option"]
```

**3 points to say:**

1. Ask why it has to be earlier.
2. Never cut security, money or backups.
3. Spell out consequences; the PM decides.

## 1. Ask why the MVP is needed early before cutting scope

The PM writes: "There's a trade fair next month, can we ship the MVP a month early?" Once you know it's a trade fair, you can see what to cut: visitors only look at the main flow, so the admin screen can wait. If the reason were a big customer asking for reports, the reports would have to stay.

## 2. Three ways to ship the MVP early

- Cut scope: drop reports and the admin screen and do that work by hand for now. This meets the date.
- Lower quality in a controlled way: run on one server with no autoscaling, logged as tech debt with a payback date.
- Add people: this only helps if the work can be split and someone already knows the codebase.

Suggest cutting scope first, because what remains is still good enough for real use. Every option keeps security, correct money handling and the ability to back up data.

## 3. Explain architecture as time spent on the next feature

"We need clean architecture" gives a PM nothing to decide on. This does: "If we skip the payment gateway layer, adding a second gateway will take 3 weeks instead of 3 days." The numbers must be your own team's estimates. Write the decision down with a review date.

## Follow-up questions

- **What if the PM picks the option you find risky?** Put the risk in writing, then commit fully to the decision.
- **How do you make sure tech debt gets repaid?** Put it on the roadmap with a date.
- **Trap:** Agreeing to the full scope and quietly dropping tests. The PM believes quality is unchanged and finds out only when bugs reach production.
