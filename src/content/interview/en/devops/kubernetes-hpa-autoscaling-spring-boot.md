---
status: hidden
title: "How does the HPA compute the pod count? Which metric should Spring Boot scale on, and why is scale-down slow?"
level: mid
access: pro
order: 580
subtopic: kubernetes
tags: [kubernetes, hpa, autoscaling, spring-boot]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-requests-limits-jvm-hpa, kubernetes-readiness-liveness-probes, prometheus-grafana-slo-alerting]
quiz:
  question: "HPA: 4 pods, target CPU 60% of requests, average CPU now 90%. How many pods does the HPA want?"
  options:
    - "5 pods, because the HPA adds only one pod at a time"
    - "8 pods, because exceeding the target doubles the count"
    - "6 pods, from ceil(4 × 90 / 60)"
    - "4 pods, because the HPA only scales above 100% CPU"
  answer: 2
  why: "The HPA computes `ceil(pods × current / target)` = ceil(4 × 1.5) = 6. There's no fixed add-one or double rule unless you set `behavior` yourself."
  wrong:
    - "The HPA computes the needed count from the ratio directly; it does not step one pod at a time."
    - "There is no doubling rule: 90/60 is a 1.5 ratio, so 4 pods become 6."
    - "The HPA compares against the 60% target, not 100%. At 90% it is already over and must scale."
---

## Short answer

The HPA (Horizontal Pod Autoscaler) computes `ceil(pods × current / target)`, with CPU as a percentage of requests. It scales up at once and waits 5 minutes before scaling down, so the pod count doesn't flap.

```mermaid
flowchart TD
  M["metrics-server<br/>or Prometheus Adapter"] --> H["HPA computes pod count"]
  H --> D["Deployment changes replicas"]
  D --> P["New pods wait to be ready"]
  P --> M
```

**3 points to say:**

1. No CPU request, no CPU-based HPA.
2. APIs: CPU or requests/second per pod.
3. Queue workers: scale on lag.

## 1. How the HPA computes pod count from CPU

With 4 pods, CPU at 90% and a 60% target, 4 × 90 / 60 = 6, so the HPA sets the Deployment to 6 pods. It ignores anything within 10% of the target: at 63% CPU the pod count stays put.

That 90% is a share of `requests.cpu`. If the container declares no request, the HPA has nothing to divide by.

## 2. Choosing an HPA metric by service type

A thread waiting on the DB uses almost no CPU, so a CPU-based HPA won't move. Pick the metric by what the pod spends its time on:

| Service type | Metric | Source |
| --- | --- | --- |
| Regular API | CPU 60–70% of requests | metrics-server |
| I/O-bound API (DB, external calls) | requests/second per pod | Micrometer → Prometheus Adapter |
| Kafka / SQS worker | lag, queue length | KEDA |

Don't scale on memory: a JVM rarely gives RAM back after GC, so pods you add are hard to remove.

## 3. The wait before scaling down

If load dips for a minute and comes back, removing pods right away means waiting for new ones to start. So the HPA uses the highest count it computed over the last 5 minutes. You tune this in `behavior`:

```yaml
behavior:
  scaleUp:   { stabilizationWindowSeconds: 0 }    # scale up at once
  scaleDown: { stabilizationWindowSeconds: 300,   # default 5 minutes
               policies: [{ type: Percent, value: 50, periodSeconds: 60 }] }
```

## 4. Adding pods before a flash sale

Metrics lag by 15 to 30 seconds, and a JVM pod takes another 20 to 60 seconds to become ready. For the first 35 to 90 seconds the old pods carry everything. Keep `minReplicas` high enough for base load, and add pods on a schedule before the sale opens.

## Follow-up questions

- **HPA and VPA both on CPU?** No; when the VPA changes the request, the HPA's division changes with it.
- **What sets `maxReplicas`?** How many connections the database can take.
- **Trap:** Letting the HPA add pods while the database is the bottleneck. Every pod opens more connections, and the DB gets overloaded sooner.
