---
title: "What are SLIs, SLOs and error budgets? What must the team do when the error budget runs out?"
level: senior
access: pro
order: 890
subtopic: sre
tags: [sre, slo, error-budget, alerting]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-grafana-slo-alerting, alertmanager-routing-grouping-inhibition, small-team-alerting-uptime-on-call]
quiz:
  question: "The SLO is 99.9% successful requests over 30 days. Mid-month, incidents have used 80% of the error budget. Per the error budget policy, the best move?"
  options:
    - "Pause risky features and prioritise reliability work until the budget recovers"
    - "Do nothing, the budget resets at month end"
    - "Lower the SLO to 99% to stop the breach"
    - "Ban deploys forever"
  answer: 0
  why: "The error budget is the failure you're allowed. When it's nearly gone, follow the agreed policy: reduce risk and fix causes until it recovers. Lowering the SLO on a whim makes the commitment meaningless."
  wrong:
    - "Only 20% of the budget is left for half a month; shipping risky features as usual will likely break the SLO first."
    - "99% allows ten times the failures; an SLO should change when user needs change, not to dodge a breach."
    - "The policy only slows risky changes until the budget recovers; a total ban would block even the fixes."
---

## Short answer

An SLI is what you measure, such as the share of successful requests. An SLO is the target for it, say 99.9% over 30 days. The error budget is what's left, 100% − SLO. When it's nearly gone, reliability comes first.

| 30-day SLO | Error budget | Equivalent downtime |
|---|---|---|
| 99% | 1% | ~7 h 12 min |
| 99.9% | 0.1% | ~43 min |
| 99.95% | 0.05% | ~22 min |
| 99.99% | 0.01% | ~4 min |

**3 points to say:**

1. Pick SLOs from user experience, never 100%.
2. The budget is risk you may spend.
3. Write the policy first, with product's agreement.

## 1. Calculating the remaining error budget

A 99.9% SLO allows about 43 minutes of failure over 30 days. On the 15th, a bad deploy takes the site down for 35 minutes. That uses roughly 80% and leaves about 8 minutes, so one more outage like it breaks the SLO.

Developers and product decide from that same number. Plenty left, keep shipping. Nearly gone, postpone risky work and fix causes until the budget recovers.

## 2. Alerting on burn rate

Errors above 0.1% for one minute aren't worth waking anyone. Watch the burn rate, which is how fast you spend compared with spreading the budget evenly over 30 days. At 14.4, the budget is gone in about 2 days, so page a person. At 1 to 3, open a ticket.

```promql
(sum(rate(http_server_requests_seconds_count{status=~"5.."}[1h]))
 / sum(rate(http_server_requests_seconds_count[1h]))) / 0.001 > 14.4
```

Join it with `and` to the same expression over `[5m]`, so the alert clears soon after errors stop.

## 3. Write the error budget policy before an incident

Keep it short, with numbers your team picks, for example:

- Under 25% budget left: freeze big features, deploy only fixes.
- One incident using over 20% of the budget: a [postmortem](https://steelreed.com/en/interview/behavioral/blameless-postmortem-action-items/) is mandatory.
- Name who can approve exceptions, such as the CTO or head of product.

## Follow-up questions

- **SLA vs SLO?** An SLA is a contract with customers and has penalties. Internal SLOs sit tighter than the SLA.
- **The SLO reads 99.95% but customers complain?** The SLI mixes every endpoint, and health checks dilute failed checkouts. Use one SLI per key journey.
- **Trap:** Setting the SLO as high as you can. 99.99% leaves about 4 minutes per 30 days, one slow rollback uses it up, and the team grows afraid to deploy.
