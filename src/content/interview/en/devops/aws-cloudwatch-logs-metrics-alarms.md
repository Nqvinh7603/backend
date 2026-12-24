---
status: hidden
title: "What is CloudWatch for? How do logs, metrics and alarms differ?"
level: junior
access: pro
order: 1310
subtopic: aws-ops
tags: [aws, cloudwatch, observability]
related: [logs-metrics-traces-incident-debug, logging-levels-stdout-structured]
quiz:
  question: "You want to be notified when the ALB's 5xx rate stays high for 5 minutes. What do you use?"
  options:
    - "Run Logs Insights by hand every morning"
    - "A CloudWatch alarm on the 5xx metric, notifying through SNS"
    - "Raise the log group's retention"
    - "Turn on DEBUG log level"
  answer: 1
  why: "An alarm watches a metric against a threshold over consecutive data points and notifies through SNS to email or Slack. Logs Insights is for investigating; retention and log level raise no alerts."
  wrong:
    - "Logs Insights is a query tool for investigating; run by hand each morning, a 2 a.m. spike is found hours later."
    - "Retention only sets how long logs are kept; it watches and notifies nothing."
    - "DEBUG just produces more logs and more cost; still nobody is told when 5xx rises."
---

## Short answer

CloudWatch is where AWS collects your logs and measurements, and raises an alert when something is wrong. **Logs** are text, **metrics** are numbers, an **alarm** watches a metric.

```mermaid
flowchart LR
  A["App stdout"] --> L["Logs"]
  E["EC2 / ALB / RDS"] --> M["Metrics"]
  M --> W["Alarm"]
  W --> S["SNS: email / Slack"]
```

**3 points to say:**

1. The app logs to stdout, an agent ships it to Logs.
2. Metrics come built in (CPU) or custom (Micrometer).
3. An alarm notifies through SNS to email or Slack.

## 1. Logs

- A log group per app, a log stream per instance or task.
- Retention defaults to never expire: set it, since you pay by storage.
- **Logs Insights** queries logs, for example filtering by `traceId`.

## 2. Metrics

- Built in: EC2 CPU, ALB request count and 5xx.
- Memory is not built in; it needs the CloudWatch agent.
- Your own numbers (orders per minute) come from Micrometer.

## 3. Alarms

Set a threshold with consecutive data points to avoid flapping. States: OK, ALARM, INSUFFICIENT_DATA. A sparse metric such as 5xx only has points when errors happen: set `TreatMissingData` to `notBreaching`, or the alarm sits in INSUFFICIENT_DATA or never returns to OK.

## Follow-up questions

- **Tracing a request across services?** X-Ray or OpenTelemetry.
- **Why do logs cost so much?** You pay per GB ingested, so avoid DEBUG in production.
- **Trap:** a CPU alarm only, with no 5xx or latency alarm. Low CPU can still mean a broken app.
