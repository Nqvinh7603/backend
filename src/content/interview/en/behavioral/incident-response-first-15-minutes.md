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
---

## Short answer

The priority is **reducing impact**, not finding the root cause yet: confirm the scope, open an incident channel with an **incident commander**, ask "**what just changed?**", and if something changed recently, **roll back first and investigate later**, while updating stakeholders on a fixed cadence.

```mermaid
flowchart TD
  A["Min 0–3: confirm, declare"] --> R["Min 3–5: IC, debugger"]
  R --> C["Min 5–10: what just changed?"]
  C -->|"recent deploy"| B["Roll back"]
  B --> V["Min 10–15: check metrics, report"]
```

**3 points to say:**

1. **Restore service first, understand the cause later**; declare the incident and open a dedicated channel.
2. **The IC coordinates and doesn't debug**; ask "what just changed?", default to **rollback** when safe (no backward-incompatible migration).
3. Verify the mitigation **on metrics** (5xx rate, latency); update **on a fixed cadence**: what's affected, what we're doing, when the next update comes.

## 1. Minutes 0–3: confirm and declare the incident

- Is the alert real? Check the dashboard: **which endpoint, which region, what % of requests**.
- If it is real, **declare an incident** and open a dedicated channel; don't handle it piecemeal in a shared chat.

## 2. Minutes 3–5: assign roles

- **Incident commander (IC)**: coordinates, decides, communicates.
- **Debuggers**: find the cause and carry out the mitigation.
- The IC **doesn't debug**: diving into debugging loses the big picture and leaves no one coordinating.

## 3. Minutes 5–10: find "what just changed"

| Change | First action |
|---|---|
| Deploy 20 minutes ago | Roll back |
| Config, feature flag | Restore the old value, turn the flag off |
| Failing dependency | Enable fallback, circuit breaker |
| Traffic spike | Rate limit, scale out |

**Roll back or fix forward?** Lean towards **rolling back** by default because the old version is proven, as long as the rollback is safe (no backward-incompatible migration). Fix forward when you can't roll back (the schema changed, data was written in a new format), or when the fix is small, clear and the pipeline is fast.

## 4. Minutes 10–15: verify and report

- Does the mitigation **show on the metrics** (5xx rate, latency)?
- Send an update with three points: **what is affected, what we are doing, when the next update is**.

## 5. Sample answer (one minute out loud)

> "First I confirm the scope on the dashboard, declare an incident and open a dedicated channel. I take the incident commander role and hand debugging to a teammate. I see a deploy 15 minutes ago, so I roll back right away because it's the most obvious suspect; the root cause goes to the postmortem. Once the 5xx rate is back to normal, I update stakeholders and set the time of the next update."

## Follow-up questions

- **The log says "Connection is not available, request timed out after 30000ms"; do you grow the pool?** Not yet. Hikari is out of connections; ask who is holding them (see the folded section below).
- **A dependency is slow and clients retry en masse?** That's a retry storm; see the folded section below.
- **What makes the answer stand out?** Talking about stakeholder communication and update cadence, not only the technical part.
- **Trap:** "You must understand the cause before acting." Restore first, understand later.

::::deep[Two common follow-ups: Hikari out of connections and retry storms]
**"Connection is not available, request timed out after 30000ms"**: Hikari is out of connections. Don't rush to grow the pool. Ask: who is holding the connections? Usually a slow query (missing index, waiting on a lock), a transaction holding a connection while calling HTTP outside, or a connection leak. Check `hikaricp_connections_pending`, the slow query log, `pg_stat_activity`. Growing the pool can push even more load onto a DB that is already overloaded.

**Retry storm**: when a dependency is slow, every client retries at once, multiplying the load so the dependency can't recover. Prevent it with exponential backoff with jitter, a retry limit, a retry budget, a circuit breaker, and retrying at one layer only.
::::
