---
title: "How do logs, metrics and traces differ in role? An API is occasionally 5 seconds slow: which do you reach for first?"
level: senior
access: max
order: 780
subtopic: observability
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
quiz:
  question: "An API is occasionally slow by exactly 5 seconds. In what order do you investigate?"
  options:
    - "Log → metric → trace: grep logs across the system first"
    - "Trace → log → metric: open a random trace first"
    - "Logs only, because logs already have every detail needed"
    - "Metric → trace → log, linked together by traceId"
  answer: 3
  why: "Metrics tell you whether there is a problem, how big, and since when; a trace shows which span takes 5 seconds; logs for that traceId give the detail. Grepping logs first drowns you in data without knowing what to look for."
  wrong:
    - "Grepping every log before you know what to look for, in which service, at what time, just drowns you in data."
    - "The slowness is occasional, so a random trace is almost surely a normal request. Metrics show when the slow ones happen."
    - "Logs give detail per event, but not how often it is slow or which span takes the 5 seconds."
---

## Short answer

**Metrics** answer "**is there a problem, how big, since when**" and drive alerts; **traces** answer "**where is it slow**"; **logs** answer "**what exactly happened**". Investigate in that order, linked by **traceId**.

```mermaid
flowchart TD
  M["Metric: p99 up since 10:05"] --> T["Trace a slow request:<br/>which span takes 5 s?"]
  T -->|"traceId"| L["Logs of that request"]
  L --> C["Cause: timeout, pool"]
```



**3 points to say:**

1. Metrics for alerting.
2. Traces narrow it down, logs give detail.
3. Round numbers like 5 seconds are usually timeouts.

## 1. What are the investigation steps?

Like a doctor visit: take the temperature (metrics) to know there's a fever; an X-ray (traces) to find where; lab tests (logs) to know what it is.

1. **Metrics**: when did p99 rise; does it match a deploy, GC, connection pool waits? **One pod or all?**
2. **Traces**: filter traces over 3 seconds; is the slow span the DB, the payment gateway, or a **gap with no span** (waiting for a thread, GC)?
3. **Logs**: filter by traceId for retries, timeouts, SQL.

## 2. What does exactly 5 seconds suggest?

Usually **a timeout**, not real slow work: a DNS retry (the Linux resolver waits 5 s), a connect timeout, or a retry after a timeout.

## 3. How do the three signals differ?

| | Metrics | Traces | Logs |
|---|---|---|---|
| Question | how many, trends | where in the call chain | what detail |
| Cost | low | medium (sampled) | high |
| For alerts | main | rare | limited |

## Follow-up questions

- **What do you alert on?** SLOs (share of requests under 300 ms), not CPU thresholds.
- **Why p99 instead of the average?** The average hides the few very slow requests.
- **The slow request has no trace?** Head sampling dropped it: use tail sampling or exemplars.
- **Trap:** "Centralized logs are enough." Without metrics and traces you don't know where to start.
