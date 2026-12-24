---
title: "How do silences differ from inhibition? How does a Karma dashboard help with several Alertmanagers, and how do you cut alert fatigue?"
level: mid
order: 870
subtopic: sre
access: pro
tags: [alertmanager, karma, alerting, on-call, observability]
posts: [observability-stack-prometheus-grafana-loki-tempo-hay-efk, spring-boot-actuator-va-giam-sat-production]
related: [alertmanager-routing-grouping-inhibition, small-team-alerting-uptime-on-call, slo-error-budget-policy]
quiz:
  question: "Tonight there's database maintenance from 22:00 to 23:00, and you know `PostgresDown` will fire. What's the right move?"
  options:
    - "A 1-hour silence with matchers `alertname=PostgresDown, instance=db-1`, a reason and an author"
    - "Add a permanent inhibit rule for `PostgresDown`"
    - "Stop Alertmanager for an hour"
    - "Delete the `PostgresDown` rule and add it back later"
  answer: 0
  why: "A silence is a manual, time-boxed mute for planned work. An inhibit rule is a fixed rule that hides consequence alerts. Stopping Alertmanager or deleting rules also loses every other alert."
  wrong:
    - "An inhibit rule mutes follow-on alerts while a source alert fires, and it sits in the config for good instead of ending after an hour."
    - "For that hour no other alert gets sent either, including a real incident in another service."
    - "It is easy to forget to add it back, and nothing records who muted it, why, or until when. A silence expires by itself."
---

## Short answer

**Inhibition** is a fixed rule in config. A **silence** is a manual, time-boxed mute for planned work. **Karma** shows alerts from several Alertmanagers on one screen.

| | Inhibition | Silence |
|---|---|---|
| Who creates it | written in config, reviewed in Git | on-call, via the UI or `amtool` |
| Duration | while the source alert fires | has an end time |
| Example | `NodeDown` hides pod alerts on that node | DB maintenance 22:00–23:00 |

**3 points to say:**

1. Inhibit for cause → consequence, silence for temporary work.
2. Silences are narrow, time-boxed and explained.
3. Alerts nobody acts on get fixed or deleted.

## 1. Scenario: a broad silence hides a real incident

- **Symptom:** after a night of DB maintenance, the team learns in the morning that payments failed from 2 a.m. and nobody was paged.
- **Cause:** on-call created a 12-hour silence on `severity=critical` "to keep it quiet".
- **Fix:** silence by the specific `alertname` and `instance`, only for the maintenance window.
- **What to say:** "A silence should be as narrow as possible and always expire."

```bash
amtool silence add alertname=PostgresDown instance=db-1 \
  --duration=1h --author=oncall --comment="DB maintenance, ticket OPS-123"
```

## 2. Karma and alert fatigue

- **Karma:** see alerts from several clusters at once. Two clusters failing DNS together means a shared incident. It also shows active silences and who made them.
- **Every week:** review alerts that fire often while nobody acts. Fix the threshold, downgrade to warning, or delete.
- Alert on symptoms users feel (errors, latency), with a `runbook_url`.

## Follow-up questions

- **Silence expires before the incident ends?** The alert fires again. By design: it forces on-call to look.
- **Do Alertmanager replicas share silences?** Yes, replicas in one cluster sync silences with each other.
- **Trap:** long silences instead of fixing the rule. See [routing, grouping and inhibition](https://steelreed.com/en/interview/devops/alertmanager-routing-grouping-inhibition/).
