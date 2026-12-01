---
title: "What is a blameless postmortem? What makes a good action item?"
level: mid
access: pro
order: 410
subtopic: incidents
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
---

## Short answer

**Blameless** means the postmortem asks "**how did the system allow this to happen**", not who got it wrong. A good action item is **specific, owned, dated and verifiable**, and favors **making the error impossible** over "be more careful".

```mermaid
flowchart TD
  I["Incident resolved"] --> A["Impact: users, duration, money"]
  A --> T["Minute-by-minute timeline"]
  T --> R["Root cause, contributing factors"]
  R --> X["Action items: owner, deadline"]
  X --> V["Verify they are done"]
```

**3 points to say:**

1. Blame makes people **hide information**, and **someone else will make the same mistake**: look for system gaps, not a person.
2. A postmortem has **impact, timeline, root cause and contributing factors, action items**.
3. Action items are **specific, owned, dated, verifiable**; prefer **eliminating the error and detecting it earlier** over "more training".

## 1. Why blameless?

- If people get blamed, they **hide information**, and the timeline goes missing exactly where it matters.
- The system allowed the error: next time **someone else** will make the same mistake.
- Ask "why could a delete command run on production without confirmation?", not "why did A run that command?".

## 2. What goes into a postmortem?

- **Summary and impact**: how many users, how long, how much money or SLO.
- **Minute-by-minute timeline**: detection, response, mitigation.
- **Root cause and contributing factors**: usually more than one.
- **What went well, and what was luck**.
- **Action items**.

## 3. What does a good action item look like?

| Weak | Strong |
|---|---|
| "Be more careful when deploying" | "5% canary, auto-rollback when 5xx > 1%, owner: B, due 15/12" |
| "Improve monitoring" | "Alert when Hikari pending > 0 for 2 minutes, with a runbook link" |
| "Review migrations carefully" | "CI blocks migrations that lock large tables (squawk/pg-lint)" |

## 4. In what order do you prioritise action items?

1. **Eliminate** the possibility of the failure.
2. **Detect** it sooner.
3. **Reduce the blast radius**.
4. **Recover faster**.
5. Documentation, training (the weakest).

Track the completion rate: a postmortem whose action items nobody does is wasted.

## 5. Sample answer

> "I once wrote the postmortem for an outage I caused myself. The main action item wasn't 'I'll be careful'; it was a CI step that blocks exactly that class of mistake, with a clear owner and due date."

## Follow-up questions

- **Does blameless mean nobody is accountable?** No. Accountability means fixing the system; deliberate misconduct still has consequences.
- **What if on-call gets woken up too often?** Audit the alerts and keep only those that lead to real action (see the fold).
- **Trap:** "There is a single root cause." Real incidents are usually a chain of factors.

::::deep[Cutting alerts when on-call is woken up too often]
- Audit alerts over 2–4 weeks: which ones led to real action?
- Delete or downgrade alerts that need no immediate action.
- Alert on **symptoms users see** (SLO, error budget burn rate) instead of causes (CPU 80%).
- Every alert must have a runbook.
- Fix recurring alert sources at the root, and set a target such as fewer than 2 off-hours pages per week.
::::
