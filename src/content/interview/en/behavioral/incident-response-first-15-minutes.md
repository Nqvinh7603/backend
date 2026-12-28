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

Reduce the impact first and look for the root cause later. Confirm the scope, ask what just changed, and roll back if there was a recent deploy.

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

## 1. Minutes 0–5: confirm the incident, assign roles

Use the first three minutes to confirm it on the dashboard: what share of requests fail, on which endpoints, since when. If it's real, declare an incident and open a dedicated channel.

Then split the roles. One person is incident commander (IC), coordinating and reporting, and others debug. Don't take both: reading logs while answering messages leaves each job half done.

## 2. Minutes 5–10: find the recent change, roll back

By minute five, ask what just changed: code, config, a feature flag, a dependency, traffic. If a deploy went out ten minutes before with no migration, roll back now. The logs will still be there to read later.

A migration that isn't backward compatible changes the answer, since the old version may break worse on the new schema. Turn the feature off with a flag or fix forward. If an external service is down, switch to the fallback and shed load.

## 3. Minutes 10–15: check metrics, update stakeholders

A finished rollback command doesn't prove users are fine. Watch 5xx return to its usual level before you say so.

Updates to stakeholders cover who is affected, what is being done and when the next update comes. Send them every 15–30 minutes, even with nothing new. Note the time of each action as you go, because nobody will remember it when the postmortem is written.

## Follow-up questions

- **Nothing changed recently?** Check dependencies, unusual traffic, resources (DB connections, full disks).
- **When do you call in more people?** Early; calling too many is cheaper than calling too late.
- **Trap:** Digging through logs for the root cause when you could roll back now. Half an hour more of understanding is half an hour more of errors for users.
