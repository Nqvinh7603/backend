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

The **HPA** (Horizontal Pod Autoscaler) computes `ceil(pods × current / target)`, with CPU as a **% of requests**. It scales up fast; scale-down waits **5 minutes** to avoid flapping.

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

## 1. Which metric for Spring Boot?

Like opening more checkout lanes: the queue length tells you more than how tired the cashiers look.

| Service type | Metric | Source |
| --- | --- | --- |
| Regular API | CPU 60–70% of requests | metrics-server |
| I/O-bound API (DB, external calls) | requests/second per pod | Micrometer → Prometheus Adapter |
| Kafka / SQS worker | lag, queue length | KEDA |

JVM memory rarely drops after GC, so **don't** scale on memory.

## 2. How do you prevent flapping?

Declare `behavior`; deviations under **10%** from the target are ignored (tolerance).

```yaml
behavior:
  scaleUp:   { stabilizationWindowSeconds: 0 }    # scale up at once
  scaleDown: { stabilizationWindowSeconds: 300,   # default 5 minutes
               policies: [{ type: Percent, value: 50, periodSeconds: 60 }] }
```

## 3. Why can't the HPA save a sudden spike?

Metrics lag 15–30 s, and a JVM pod needs another 20–60 s to become ready. Keep `minReplicas` high enough for base load, and scale on a schedule before known peaks (flash sales).

## Follow-up questions

- **HPA and VPA both on CPU?** No; they fight over the same thing.
- **What sets `maxReplicas`?** How many connections the database can take, not just CPU.
- **Trap:** "Adding pods fixes slowness." If the database is the bottleneck, more pods just overload it faster.
