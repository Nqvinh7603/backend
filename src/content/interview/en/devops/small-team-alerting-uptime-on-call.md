---
status: hidden
title: "A small team with a few servers: what should you alert on, how do you set uptime checks, and how do you avoid alert floods?"
level: senior
access: max
order: 880
subtopic: sre
tags: [monitoring, alerting, on-call, cloudwatch, uptime]
posts: []
related: [prometheus-grafana-slo-alerting, aws-cloudwatch-logs-metrics-alarms, tls-certificate-errors-chain-expiry]
quiz:
  question: "The alert channel gets 200 messages a day, mostly \"CPU > 70%\" that clears within a minute. What should you do?"
  options:
    - "Remove or fix that alert: only alert when it lasts and someone must act"
    - "Mute the alert channel so the team can focus"
    - "Upgrade the server so CPU never goes above 70%"
    - "Add more on-call people to share the 200 messages"
  answer: 0
  why: "Alerts that need no action teach the team to ignore them, and then real ones get missed (alert fatigue). Add a duration (5 minutes) or delete it. Muting the channel also hides real incidents."
  wrong:
    - "With the channel muted, real incidents pass in silence too."
    - "CPU at 70% for a minute is not an incident; upgrading spends money to please a badly set alert."
    - "The 200 noisy messages remain; more people just learn to ignore them."
---

## Short answer

Alert on **what users feel** (site unreachable, 5xx errors, slowness) and **what is about to break** (disk, RAM, CPU credits, certificates, backups). Every alert must **need someone to act**; an alert that needs no action gets deleted.

| Kind | Alert | Example threshold |
| --- | --- | --- |
| Users feel it | external uptime check | 2 failures in a row |
| Users feel it | 5xx rate, p95 latency | > 2% or > 1 s for 5 minutes |
| About to break | disk, RAM; CPU credits (burstable) | > 85%; near 0 |
| About to break | certificate, backup age | < 14 days, > 26 hours |

**3 points to say:**

1. Alert on symptoms, not on every metric.
2. Every alert has an action and a runbook.
3. Page a person only when users are affected.

## 1. How do you set up uptime checks?

Like a smoke alarm: put it where smoke passes, not inside the kitchen while you cook.

- Check from **outside** (Route 53 health checks, Uptime Kuma), not from the server itself.
- Hit an endpoint that checks the DB (`/actuator/health`), not just a static page.

## 2. How do you avoid alert floods?

- Add a **duration**: "> 85% for 10 minutes".
- Split levels: **page** (site down) and **ticket** (disk at 85%, handled in working hours).
- Review weekly: an alert that fired and nobody acted on gets fixed or deleted.

## 3. On-call for a small team?

- A weekly rotation with a backup person.
- **Acknowledge** so others know someone has it.

## Follow-up questions

- **Wiring on AWS?** CloudWatch alarm → SNS → email, Slack or phone.
- **What if monitoring itself dies?** Use a heartbeat: no signal for 10 minutes raises an alert.
- **CPU at 20% yet the site is slow?** A burstable instance in standard mode ran out of credits: alarm on `CPUCreditBalance`.
- **Trap:** alerting only on CPU; the app hangs on exhausted DB connections while CPU sits at 5%.
