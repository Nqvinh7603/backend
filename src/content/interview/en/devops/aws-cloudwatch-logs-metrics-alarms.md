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

CloudWatch collects logs and measurements from your AWS systems. Logs are text, metrics are numbers over time, and an alarm watches a metric and notifies you when it crosses a threshold.

```mermaid
flowchart LR
  A["App stdout"] --> L["Logs"]
  E["EC2 / ALB / RDS"] --> M["Metrics"]
  M --> W["Alarm"]
  W --> S["SNS: email / Slack"]
```

**3 points to say:**

1. The app writes stdout, an agent ships it to Logs.
2. Metrics are built in or sent by you.
3. Alarms notify through SNS.

## 1. Finding logs by `traceId` with Logs Insights

A customer reports a failed order and you have the `traceId` from the response. An app usually has one log group, and each instance or task writes its own log stream inside it. Open Logs Insights on that group, filter by `traceId`, and you get the lines of that one request whichever machine it ran on.

A new log group keeps logs forever. Storage is billed by size, so set retention when you create it.

## 2. Built-in metrics and metrics you send yourself

EC2 CPU, ALB request count and ALB 5xx count are there already. EC2 memory isn't; you need the CloudWatch agent to see it. Business numbers, such as orders per minute, are sent by the app through Micrometer.

## 3. A 5xx alarm stuck in INSUFFICIENT_DATA

An alarm is in one of three states: OK, ALARM or INSUFFICIENT_DATA. Pair the threshold with a number of consecutive points, for example 5 one-minute points, so one bad minute doesn't send an alert.

The ALB's 5xx metric only has points when errors happen. While all is well there is no data, so the alarm sits in INSUFFICIENT_DATA or never returns to OK. Set `TreatMissingData` to `notBreaching` to treat those gaps as normal.

## Follow-up questions

- **Following a request across services?** Use X-Ray or OpenTelemetry.
- **Why do logs cost so much?** Mostly the GB ingested, so keep DEBUG off in production.
- **Trap:** With only a CPU alarm, a hung DB can fail requests in bulk while CPU stays low, and nobody is told. Add 5xx and latency alarms.
