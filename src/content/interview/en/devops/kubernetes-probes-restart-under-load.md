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

Liveness waits only **1 second** by default. At peak the probe **queues in a busy thread pool** or **checks a slow DB**, times out, and the pod restarts; the rest take more load and **fall one after another**.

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

## 1. Confirm it is the probe

Like a doctor taking a pulse while the patient is sprinting: a fast pulse doesn't mean illness.

```bash
kubectl describe pod order-7f9c   # Events: Liveness probe failed ... context deadline exceeded
kubectl get pod order-7f9c -o jsonpath='{.status.containerStatuses[0].lastState}'
```

| Sign | Meaning |
|---|---|
| exit 143, liveness failed event | restarted by the probe |
| exit 137, `OOMKilled` | out of memory, not the probe |
| restarts line up with peak hours or a slow DB | the probe depends on load or the DB |

## 2. How to fix it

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

- Use **`/actuator/health/liveness`**, not `/actuator/health`: the aggregate endpoint includes the DB and Redis.
- **`management.server.port=8081`**: Actuator runs on its own server and doesn't compete for threads with real requests.
- Make liveness **slower to act** than readiness: under overload, take the pod out of the Service instead of killing it.

## 3. What about GC?

A full GC that pauses the JVM for seconds also makes probes miss. Check the GC log: if long pauses line up with the failures, fix the heap or GC instead of only loosening the probe.

## Follow-up questions

- **Downside of a separate port?** The probe can no longer see that the main connector is saturated; if readiness should reflect that, keep it on the main port.
- **Simply not enough pods?** Add an HPA and cap load with rate limiting; probes don't replace capacity.
- **Trap:** "Have liveness check the DB to be safe." A 30-second DB slowdown restarts every pod at once; see [readiness, liveness, startup](https://steelreed.com/en/interview/devops/kubernetes-readiness-liveness-probes/).
