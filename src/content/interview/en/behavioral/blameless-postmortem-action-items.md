---
title: "What is a blameless postmortem? What makes a good action item?"
level: mid
access: pro
order: 410
subtopic: incidents
tier: extended
tags: [postmortem, incident, on-call]
posts: [xu-ly-su-co-va-postmortem]
related: [incident-response-first-15-minutes, estimating-feature-work]
quiz:
  question: "An incident happened because a developer ran a delete command on production by mistake. Which action item is best per the page?"
  options:
    - "Remind that developer to be more careful on production"
    - "Block direct deletes and add a confirmation step; owner A, due Dec 15"
    - "Run another SQL training session for the whole team"
    - "Name the person at fault in the postmortem as a lesson"
  answer: 1
  why: "A good action item is specific, owned, dated and verifiable, and makes the error impossible. Being more careful or more training changes nothing in the system, so the next person makes the same mistake."
  wrong:
    - "A reminder changes nothing in the system: someone else, or the same dev when tired, can still mistype that command."
    - "The dev knows SQL; this was a slip, not a knowledge gap. More training does not block the next slip."
    - "Naming someone is blame, the opposite of blameless. Next time people hide mistakes instead of reporting early."
---

## Short answer

**Blameless** means the postmortem asks "**how did the system allow this to happen**", not who was wrong. A good action item has **an owner and a date** and makes the mistake **impossible to repeat**.

```mermaid
flowchart TD
  I["Incident resolved"] --> A["Impact: users, duration, money"]
  A --> T["Minute-by-minute timeline"]
  T --> R["Root cause, contributing factors"]
  R --> X["Action items: owner, deadline"]
  X --> V["Verify they are done"]
```

**3 points to say:**

1. Ask about the system, not the person.
2. Action items have an owner and a date.
3. Fix the system, don't say "be careful".

## 1. Why no blame?

Like an air-crash investigation: investigators look for why the process let the pilot err, not just at punishing the pilot. Blame makes people hide mistakes next time, and someone else repeats the same one.

## 2. What goes in a postmortem?

1. **Impact**: how many users, how long, how much money.
2. **Minute-by-minute timeline**: when it was detected, who did what.
3. **Cause and contributing factors**: ask "why" repeatedly, stop where a system fix is possible.
4. **Action items** and a check that they're done.

## 3. What does a good action item look like?

Incident: a developer accidentally ran a delete command on production.

| Weak | Good |
|---|---|
| "Remind the dev to be more careful" | "Block direct deletes on production, add a confirmation step; owner A, due 15/12" |
| "More SQL training" | "Production access is read-only by default; owner B, due 20/12" |

A few finished items beat many abandoned ones.

## Follow-up questions

- **Who writes the postmortem?** The incident lead drafts, the group reviews; share widely so other teams learn.
- **How do you make sure action items get done?** Real tickets, tracked in the weekly meeting until closed.
- **Trap:** naming the person as the "root cause". That's a symptom; the cause is the system that allowed it.
