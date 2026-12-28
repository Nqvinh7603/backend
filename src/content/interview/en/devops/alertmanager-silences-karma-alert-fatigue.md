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

Inhibition is a fixed rule in config. A silence is a manual mute with an end time. Karma shows alerts from several Alertmanagers on one screen.

| | Inhibition | Silence |
|---|---|---|
| Who creates it | written in config, reviewed in Git | on-call, via the UI or `amtool` |
| Duration | while the source alert fires | has an end time |
| Example | `NodeDown` hides pod alerts on that node | DB maintenance 22:00–23:00 |

**3 points to say:**

1. Inhibit for cause → consequence, silence for temporary work.
2. Silences are narrow, time-boxed and explained.
3. Alerts nobody acts on get fixed or deleted.

## 1. Narrow, time-limited silences for maintenance

DB maintenance starts at 22:00 and on-call mutes all of `severity=critical` for 12 hours to keep things quiet. At 2 a.m. the payments service starts failing. The alert does fire, but it is critical too, so it is muted and nobody knows until morning.

The maintenance touches one DB for one hour, so the silence should cover exactly that:

```bash
amtool silence add alertname=PostgresDown instance=db-1 \
  --duration=1h --author=oncall --comment="DB maintenance, ticket OPS-123"
```

An inhibit rule doesn't fit here: it needs a source alert that is firing, and it stays in the config after the work is done.

## 2. Karma combines alerts from several Alertmanagers

With one Alertmanager per cluster, on-call has to open each of them. In Karma, alerts from every cluster sit next to each other, so a shared incident is easy to spot. It also lists active silences and who created them.

## 3. Reviewing alerts to reduce alert fatigue

Each week, pick out the alerts that fire often while nobody does anything, then fix the threshold, downgrade them to warning or delete them. Those you keep should follow what users notice, such as error rate or latency, and carry a `runbook_url`.

## Follow-up questions

- **Silence expires before the incident ends?** The alert fires again, by design, so on-call has to look.
- **Do Alertmanager replicas share silences?** Yes, replicas in one cluster sync silences with each other.
- **Trap:** Extending a silence week after week instead of fixing the rule, so nobody hears the real failure. See [routing, grouping and inhibition](https://steelreed.com/en/interview/devops/alertmanager-routing-grouping-inhibition/).
