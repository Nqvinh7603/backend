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

Prometheus detects problems and sends alerts. Alertmanager decides who gets them, how they are grouped and which ones are held back.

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

## 1. An inhibit rule mutes pod alerts when a node dies

At 3 a.m. `NodeDown` fires as critical, along with 40 pod alerts at warning level. With the config below, the on-call phone rings only for `NodeDown`. The pod alerts carry the same `node` label, so the inhibit rule holds them back.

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

If both sides lack the `node` label they still count as equal, so unrelated warnings can get muted by mistake.

## 2. How `group_wait`, `group_interval` and `repeat_interval` work

Suppose the node is fine and 40 pods fail because of a bad deploy. They share `alertname` and `cluster`, so they form one group. Alertmanager collects them for 30 seconds and sends one message. If more pods fail, the next update comes at least 5 minutes later. If nobody fixes it, the reminder comes after 4 hours.

## 3. `severity`, `team` and `runbook_url` in the rule

The rule has to set `severity` and `team` for the alert to reach the right people. Add `for: 5m` so a short spike doesn't page on-call, and a `runbook_url` so on-call knows the first step.

## Follow-up questions

- **Running several Alertmanagers?** They form a cluster and de-duplicate; Prometheus sends to all of them.
- **Grouped, yet 40 pods page one by one?** `group_by` includes `pod`, so each pod is its own group. Remove that label.
- **Trap:** Marking every alert `critical`. On-call gets used to ignoring them, and nobody wakes up for the real incident.
