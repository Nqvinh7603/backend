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

**SLI**: what you actually measure (share of successful requests). **SLO**: the target, say 99.9% over 30 days. **Error budget** = 100% − SLO: the failure you're allowed. Budget left means ship fast; nearly gone means **reliability first**.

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

## 1. Alerting on burn rate

Like monthly pocket money: spend slowly and you're fine; 80% gone by mid-month means tightening up.

Don't alert every time errors cross 0.1% in a minute. Alert on **burn rate**: burning 14.4× too fast (budget gone in about 2 days) pages someone; 1–3× opens a ticket.

```promql
(sum(rate(http_server_requests_seconds_count{status=~"5.."}[1h]))
 / sum(rate(http_server_requests_seconds_count[1h]))) / 0.001 > 14.4
```

Join it with `and` to the same expression over `[5m]`, so the alert clears soon after errors stop.

## 2. What's in an error budget policy?

- Under 25% budget left: freeze big features, ship only fixes.
- One incident using over 20% of the budget: a postmortem is mandatory.
- Who can approve exceptions (CTO, head of product).

## Follow-up questions

- **SLA vs SLO?** An SLA is a contract with customers and penalties; internal SLOs sit tighter than the SLA.
- **How do you write a postmortem?** See [Blameless postmortems](https://steelreed.com/en/interview/behavioral/blameless-postmortem-action-items/).
- **SLO reads 99.95% but customers complain?** The SLI mixes every endpoint and health checks dilute failed checkouts: one SLI per key journey.
- **Trap:** "The higher the SLO, the better." Each extra nine costs many times more and slows every deploy.
