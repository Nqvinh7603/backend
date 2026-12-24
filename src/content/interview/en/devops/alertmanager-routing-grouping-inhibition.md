---
title: "What does Alertmanager do? How do routing, grouping, inhibition and silences cut alert storms?"
level: mid
access: pro
order: 860
subtopic: sre
tags: [prometheus, alertmanager, alerting, on-call]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [prometheus-grafana-slo-alerting, small-team-alerting-uptime-on-call, slo-error-budget-policy]
quiz:
  question: "A node dies; 40 pods on it fire alerts, along with a `NodeDown` alert. You want on-call to get only `NodeDown`. What do you use?"
  options:
    - "Silence all pod alerts forever"
    - "Raise `for:` on every rule to 1 hour"
    - "Delete the pod alert rules"
    - "An inhibit rule: while `NodeDown` fires, suppress pod alerts with the same `node` label"
  answer: 3
  why: "Inhibition suppresses consequence alerts while the root-cause alert fires and labels match. A silence is a temporary manual mute; deleting rules loses alerts when a pod really fails."
  wrong:
    - "A silence is a manual, time-limited mute for maintenance; muting forever also hides pods failing on healthy nodes."
    - "A long `for:` only delays every alert by an hour, real ones too; if the node stays down longer, all 40 still fire."
    - "With the rules gone, a pod failing on a healthy node raises no alert at all."
---

## Short answer

Prometheus **detects** and sends alerts; **Alertmanager** decides **who gets them, how they're grouped, and what's suppressed**. **Routes** match labels, **grouping** merges many alerts into one message, **inhibition** hides consequence alerts, **silences** mute during maintenance.

| Feature | Example |
|---|---|
| route | `severity=critical` → page on-call |
| group_by | by `alertname, cluster`: 40 pods become 1 message |
| group_wait, group_interval, repeat_interval | wait 30s to batch, 5m between updates, remind after 4h |
| inhibit | `NodeDown` hides pod alerts on that node |
| silence | mute 2 hours during DB maintenance |

**3 points to say:**

1. Prometheus detects, Alertmanager delivers.
2. Group and inhibit to avoid storms.
3. Critical pages a human, warnings go to chat.

## 1. Sample config

Like a call centre: one incident brings 40 calls, the operator bundles them and passes one to the engineer.

```yaml
route:
  receiver: chat-warning
  group_by: [alertname, cluster]
  group_wait: 30s
  group_interval: 5m
  repeat_interval: 4h
  routes:
    - matchers: [severity="critical"]
      receiver: oncall-phone
inhibit_rules:
  - source_matchers: [alertname="NodeDown"]
    target_matchers: [severity="warning"]
    equal: [node]
```

A label in `equal` that both alerts lack still counts as equal: without `node`, unrelated warnings get muted.

## 2. What does a good rule look like?

- `for: 5m` so short spikes don't fire.
- `severity` and `team` labels so it routes to the right people.
- A `runbook_url`: on-call knows the first step.

## Follow-up questions

- **Rotations and escalation?** Alertmanager sends to PagerDuty or Grafana IRM, which handle schedules.
- **Running several Alertmanagers?** They form a cluster and de-duplicate; Prometheus sends to all of them.
- **Grouped, yet 40 pods page one by one?** `group_by` includes `pod`, so each pod is its own group: group by `alertname, cluster`.
- **Trap:** every alert is `critical`: on-call learns to ignore them, and when a real incident hits nobody wakes up.
