---
title: "Spring Boot pods restart right at peak load and the app log shows no errors. How do you suspect the probes, and how do you fix them?"
level: senior
access: pro
order: 660
subtopic: k8s-ops
tags: [kubernetes, probes, actuator, troubleshooting]
posts: [kubernetes-cho-backend-dev, spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-readiness-liveness-probes, jvm-container-crashloop-oomkilled-debug, kubernetes-hpa-autoscaling-spring-boot, circuit-breaker-bulkhead-cascading-failure]
quiz:
  question: "At peak, `kubectl describe pod` shows `Liveness probe failed: ... context deadline exceeded`, pods keep restarting, exit code 143. Most likely cause?"
  options:
    - "The container was OOMKilled for exceeding its memory limit"
    - "The probe queues behind real requests in a full thread pool and misses the default 1-second `timeoutSeconds`"
    - "The image is pulled again on every restart"
    - "The startup probe has not finished, so liveness does not run"
  answer: 1
  why: "Exit 143 means SIGTERM after a failed liveness probe, not OOM (137). Context deadline exceeded means the probe did not answer in time: every Tomcat thread is busy, or the probe also checks a slow DB."
  wrong:
    - "OOMKilled gives exit code 137 with reason `OOMKilled`; this is 143, a SIGTERM from the kubelet."
    - "Pulling the image again only makes restarts slower; it does not make a liveness probe time out."
    - "While the startup probe is unfinished, liveness does not run, yet here liveness is running and failing."
---

## Short answer

Liveness waits only 1 second by default. At peak the probe queues behind real requests, or checks a slow DB, so it times out and a healthy pod is restarted.

```mermaid
flowchart TD
  T["Peak load"] --> Q["All 200 Tomcat threads busy"]
  Q --> P["Liveness waits > 1 s"]
  P --> R["3 failures: restart"]
  R --> M["Remaining pods take more load"]
  M --> Q
```

**3 points to say:**

1. Read events and exit codes first.
2. Liveness checks only the app's insides, with a generous timeout.
3. Readiness must fail before liveness.

## 1. Confirming the probe from events and exit codes

The kubelet orders the restart, so the reason is recorded in Kubernetes and the app log never mentions it.

```bash
kubectl describe pod order-7f9c   # Events: Liveness probe failed ... context deadline exceeded
kubectl get pod order-7f9c -o jsonpath='{.status.containerStatuses[0].lastState}'
```

| Sign | Meaning |
|---|---|
| exit 143, liveness failed event | restarted by the probe |
| exit 137, `OOMKilled` | out of memory, not the probe |
| exit 137, reason `Error`, liveness failed event | the probe again; the app was too slow to stop and got killed |

Restarts that line up with peak hours or a slow DB make the probe even more likely.

## 2. Moving probes to a separate port with longer timeouts

```yaml
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8081 }
  timeoutSeconds: 3
  periodSeconds: 10
  failureThreshold: 6        # ~60 seconds before a restart
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8081 }
  timeoutSeconds: 3
  failureThreshold: 3        # leaves the Service before liveness acts
```

With `management.server.port=8081` Actuator runs on its own server, so it can answer even when all 200 Tomcat threads are busy. The path has to be `/actuator/health/liveness`, because `/actuator/health` includes the DB and Redis.

With these settings, about 30 seconds of failed readiness takes the pod out of the Service, while liveness needs about 60 seconds of failures to restart it. An overloaded pod stops getting new requests instead of being killed.

## 3. A full GC can also time out the liveness probe

During a full GC of several seconds the separate port can't answer either. Compare the GC log with the times the probe failed. If they match, fix the heap or the GC; loosening the probe alone only hides the problem.

## Follow-up questions

- **Any downside to a separate port?** The probe no longer sees that the main connector is saturated. If readiness should reflect that, keep it on the main port.
- **What if there really aren't enough pods?** Add an HPA and shed load with rate limiting; tuning probes adds no capacity.
- **Trap:** Let liveness check the DB and one slow spell restarts every pod at once; see [readiness, liveness, startup](https://steelreed.com/en/interview/devops/kubernetes-readiness-liveness-probes/).
