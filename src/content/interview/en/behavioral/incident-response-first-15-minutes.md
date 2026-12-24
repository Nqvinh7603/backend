---
title: "Your API's 5xx rate suddenly spikes. What do you do in the first 15 minutes?"
level: senior
access: pro
order: 420
subtopic: incidents
tags: [incident, on-call, rollback]
posts: [xu-ly-su-co-va-postmortem]
related: [blameless-postmortem-action-items, deadline-pressure-estimate-communication]
quiz:
  question: "The 5xx rate spikes 10 minutes after a deploy (no migration). What do you do first?"
  options:
    - "Read logs to find the root cause before touching anything"
    - "Roll back, confirm 5xx drops on the metrics, investigate later"
    - "Write a hotfix and deploy it on top of the bad release"
    - "Wait to see if it clears up before telling anyone"
  answer: 1
  why: "Restore service first, understand later: with a recent change and a safe rollback, roll back. Hunting the root cause first keeps users in the outage longer."
  wrong:
    - "Users keep hitting 5xx while you read logs. The deploy is the clear suspect, so roll back first."
    - "A hotfix under pressure takes longer and can add new bugs, while rollback returns to a version known to work."
    - "A deploy-caused error rarely clears by itself. Waiting silently prolongs the incident and keeps help away."
---

## Short answer

The priority is **reducing impact**, not finding the root cause yet: confirm the scope, ask "**what just changed**". If there was a recent deploy, **roll back first, investigate later**.

```mermaid
flowchart TD
  A["Min 0–3: confirm, declare"] --> R["Min 3–5: IC, debugger"]
  R --> C["Min 5–10: what just changed?"]
  C -->|"recent deploy"| B["Roll back"]
  B --> V["Min 10–15: check metrics, report"]
```

**3 points to say:**

1. Restore first, find the cause later.
2. Ask what just changed.
3. Update on a fixed cadence.

## 1. What happens in minutes 0–5?

Like firefighters: put the fire out first, investigate the cause later.
- **Confirm** on the dashboard: what % of 5xx, which endpoints, since when.
- **Declare an incident** and open a dedicated channel.
- Split roles: an **incident commander** (IC) coordinates and reports, others debug. One person doesn't do both.

## 2. What do you look for in minutes 5–10?

Ask "**what just changed**": a deploy, config, feature flag, a dependency, traffic.
- 5xx up 10 minutes after a deploy, no migration: **roll back** now.
- A non-backward-compatible migration: rolling back may break more; disable via a feature flag or fix forward.
- An external service is down: switch to the fallback, shed load.

## 3. And minutes 10–15?

- **Check metrics**: has 5xx really dropped, not just "we rolled back".
- **Update stakeholders** on a fixed cadence (15–30 minutes): impact, what's being done, when the next update is.
- Keep a timeline for the postmortem.

## Follow-up questions

- **Nothing changed recently?** Check dependencies, unusual traffic, resources (DB connections, full disks).
- **When do you call in more people?** Early; calling too many is cheaper than calling too late.
- **Trap:** reading logs for the root cause before touching anything, so users suffer longer.
