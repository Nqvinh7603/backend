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
  question: "An incident happened because a developer ran a delete command on production by mistake. Which action item is best?"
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

A blameless postmortem asks how the system let the mistake happen and leaves out who was wrong. A good action item has an owner and a date, can be verified, and stops the mistake from recurring.

```mermaid
flowchart TD
  I["Incident resolved"] --> A["Impact: users, duration, money"]
  A --> T["Minute-by-minute timeline"]
  T --> R["Root cause, contributing factors"]
  R --> X["Action items: owner, deadline"]
  X --> V["Verify they are done"]
```

**3 points to say:**

1. Look for the gap in the system.
2. Every item has an owner and a date.
3. Block it with tooling, not reminders.

## 1. A DELETE run on production by mistake

A developer meant to clear test data on staging, but the terminal window was connected to production. If the postmortem concludes "the developer was careless", the same account can still delete real data next week, and someone else can still pick the wrong window.

A blameless write-up asks why an everyday account has delete rights and why there was no confirmation step. The people involved also feel safe giving the full details, because nobody is going to hold it against them.

## 2. The four parts of a postmortem

1. Impact: how many users, for how long, how much money.
2. A minute-by-minute timeline: when it was detected, who did what.
3. Cause and contributing factors: keep asking "why" until you reach something a system change can fix.
4. Action items, with a date to check that they are done.

## 3. An action item has to change the system

Neither "remind the dev to be careful" nor "more SQL training" stops the next slip. For this incident you could write:

- Block direct deletes on production and add a confirmation step. Owner A, due December 15.
- Make production accounts read-only by default. Owner B, due December 20.

On the due date, run a delete from an ordinary account; if it is refused, the item is verified.

## Follow-up questions

- **Who writes the postmortem?** The person who led the response drafts it and the group reviews it.
- **How do you make sure action items get done?** Create real tickets and go over them in the weekly meeting until they close.
- **Trap:** Writing the name of whoever typed the command under root cause. Next time people hide mistakes, and the permission gap is still there.
