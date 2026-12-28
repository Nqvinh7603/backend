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
  why: "Metrics tell you whether there is a problem, how big, and since when; a trace shows which span takes 5 seconds; logs for that traceId give the detail. Grepping logs first returns too many lines before you know what to look for."
  wrong:
    - "Grepping every log before you know what to look for, in which service, at what time, returns more than you can filter."
    - "The slowness is occasional, so a random trace is almost surely a normal request. Metrics show when the slow ones happen."
    - "Logs give detail per event, but not how often it is slow or which span takes the 5 seconds."
---

## Short answer

Start with metrics to see when it got slow, open a trace to see where, then read the logs for that traceId to learn why.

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

## 1. Using metrics to see when the API got slow

The chart shows p99 climbing from 10:05, so look at what else happened then: a deploy, a long GC pause, a pool out of connections. Split the chart by pod as well. If one pod is slow, suspect it or its node; if all of them are, suspect something shared such as the DB.

Metrics are aggregated numbers, so they are cheap, cover every request and suit alerts.

## 2. Using traces and logs to find the slow step

Filter for traces over 3 seconds in that window and find the longest span. It may be a SQL query or a call to the payment gateway. Sometimes there is a gap no span covers, which means the request was waiting for a thread or the JVM was in GC.

Take the traceId and filter the logs with it. You get only that request's lines: the retry, the timeout error, the SQL that ran. Logs hold the most detail and cost the most to store, so they come last, once you know what to look for.

## 3. Why exactly 5 seconds usually means a timeout

Work that is really slow takes 3 seconds one time and 7 the next. When it is 5 every time, there is almost certainly a timeout behind it. Suspect DNS first: the Linux resolver waits 5 seconds by default before asking again. After that, check the connect timeouts in your HTTP client and pool settings.

## Follow-up questions

- **What do you alert on?** An SLO, such as the share of requests under 300 ms. High CPU doesn't always mean users feel it.
- **The slow request has no trace?** Head sampling dropped it. Use tail sampling to keep slow traces.
- **Trap:** With only centralized logs, you end up grepping the whole system without knowing which service or what time to look at.
