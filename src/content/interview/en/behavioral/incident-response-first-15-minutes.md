---
title: "Your API's 5xx rate suddenly spikes. What do you do in the first 15 minutes?"
level: senior
access: pro
order: 110
tags: [incident, on-call, rollback]
posts: [xu-ly-su-co-va-postmortem]
related: [blameless-postmortem-action-items, deadline-pressure-estimate-communication]
---

## Short answer

The priority is reducing impact, not finding the root cause. I confirm the scope on dashboards, open an incident channel and assign an incident commander, check "what just changed" (deploy, config, feature flag, traffic, dependency), and if there was a recent change, roll back first and investigate later. In parallel, update stakeholders on a fixed cadence.

## Deep dive

### The first 15 minutes
- **Minutes 0–3**: confirm the alert is real and the scope: which endpoints, which region, what % of requests. Declare the incident and open a dedicated channel.
- **Minutes 3–5**: assign roles. The incident commander coordinates, decides and communicates; others debug. The IC shouldn't debug, because they lose the big picture and nobody is coordinating.
- **Minutes 5–10**: find the latest change. A deploy 20 minutes ago? → roll back. A failing dependency? → enable fallbacks, open the circuit breaker, turn off the feature flag.
- **Minutes 10–15**: verify the mitigation on metrics; send an update: "what's affected, what we're doing, next update at…".

### Roll back or fix forward
Roll back when a recent change is the suspect and rollback is safe (no backward-incompatible migration). Fix forward when rollback isn't feasible (schema already changed, data already written in the new format) or the fix is small, obvious and the pipeline is fast. Default to rollback because it's a known-good state.

### Example: "Connection is not available, request timed out after 30000ms"
That's Hikari running out of connections. Don't rush to enlarge the pool. Ask who is holding connections: usually slow queries (missing index, locks), transactions holding a connection while making outbound HTTP calls, or a connection leak. Look at `hikaricp_connections_pending`, the slow query log, `pg_stat_activity`. A bigger pool can pile more load onto a DB that's already overloaded.

### Retry storms
When a dependency slows down, every client retrying multiplies the load and the dependency can't recover. Prevent it with exponential backoff with jitter, capped attempts, retry budgets, circuit breakers, and retrying at only one layer.

## Tips & follow-ups

- Sample phrasing: "I rolled back first because the deploy 15 minutes earlier was the obvious suspect; the root cause went to the postmortem."
- Senior signal: talk about stakeholder communication and update cadence, not just the technical steps.
- **Common misconception:** you must understand the cause before acting. Restore service first, understand later.
