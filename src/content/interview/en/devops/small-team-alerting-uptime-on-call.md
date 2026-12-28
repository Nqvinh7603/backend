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

Alert on what users feel (site down, 5xx, slowness) and on what is about to break (disk, RAM, certificates, backups). If an alert fires and nobody has to do anything, delete it.

| Kind | Alert | Example threshold |
| --- | --- | --- |
| Users feel it | external uptime check | 2 failures in a row |
| Users feel it | 5xx rate, p95 latency | > 2% or > 1 s for 5 minutes |
| About to break | disk, RAM; CPU credits (burstable) | > 85%; near 0 |
| About to break | certificate, backup age | < 14 days, > 26 hours |

**3 points to say:**

1. Alert on symptoms.
2. Every alert has an action and a runbook.
3. Page a person only when users are affected.

## 1. Uptime checks from outside

The app has used up its DB connections, every request sits waiting, and the CPU is idle. With only a CPU alert, nobody knows until a customer calls. An uptime check from outside catches this.

Use Route 53 health checks, or Uptime Kuma on a different machine. Point it at `/actuator/health` to cover the DB too; a static page still returns 200 when the DB is dead.

## 2. Cutting noisy alerts

The channel gets 200 alerts a day. Most say "CPU > 70%" and clear within a minute. Everyone learns to scroll past, and the real one goes by as well (alert fatigue). Require a duration before it fires, such as above 85% for 10 minutes.

Site down means a phone call at any hour, while disk at 85% becomes a ticket for the morning. Go through the list weekly and drop the useless ones.

## 3. Setting up an on-call rotation

Each week one person is on call and another is backup. Whoever takes it presses acknowledge; if nobody has after a few minutes, the system calls the backup.

## Follow-up questions

- **How do you wire it on AWS?** CloudWatch alarm → SNS → email, Slack or phone.
- **CPU at 20% yet the site is slow?** A burstable instance in standard mode may be out of credits. Put an alarm on `CPUCreditBalance`.
- **Trap:** Running the monitoring tool on the server it watches. When the server dies, so does the tool, and nobody is told. Host it elsewhere and add a heartbeat: 10 minutes without a signal raises an alert.
