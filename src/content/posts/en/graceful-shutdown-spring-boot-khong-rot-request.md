---
title: "Graceful shutdown in Spring Boot: deploys that drop no requests"
description: "Every deploy gives a few requests a 502, even though the new version is fine. Follow one pod from the moment it is told to stop until it exits, see where requests fall, which numbers to set, and how to measure until no errors are left."
date: 2026-12-15
area: spring
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [spring-boot, graceful-shutdown, kubernetes, docker, zero-downtime, deploy]
---

:::summary
Requests drop during a deploy because the load balancer still sends traffic to a pod that is stopping, or because the app exits before it has finished. The first needs a `preStop` wait of a few seconds; Spring Boot handles the second, and has done so by default since 3.4. Add the two waits together and keep them under the grace period, or the pod still gets killed halfway.
:::

At ten in the morning you deploy `order-api`. The new version has no bugs, and still the dashboard shows a handful of 502s before going quiet. Those requests were lost on the old pods, in the half minute between being told to stop and actually exiting. An old pod has to shut down in this order:

```mermaid
flowchart LR
  A["Removed from the load balancer"] --> B["Wait a few seconds<br/>preStop"]
  B --> C["SIGTERM: stop accepting,<br/>finish requests"]
  C --> D["Stop background work,<br/>close pools"]
  D --> E["Exit before the<br/>grace period"]
```

## preStop keeps the pod serving until it leaves the load balancer

**Make the pod wait a few seconds before it stops, because load balancers need time to stop sending it requests.**

Kubernetes tells the container to stop and takes the pod out of the Service at the same moment. The second change needs a few seconds to reach every node and load balancer. If the app has already closed its port, the customer gets a 502.

```yaml
spec:
  terminationGracePeriodSeconds: 45     # > 10 + 25
  containers:
    - name: app
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
      readinessProbe:
        httpGet: { path: /actuator/health/readiness, port: 8080 }
```

- `preStop` runs before the JVM receives SIGTERM, so for those 10 seconds the app serves as usual.
- Set `maxUnavailable: 0` and `maxSurge: 1` so a new pod is ready before an old one goes.
- `preStop.sleep` needs Kubernetes 1.30 or later. On an older cluster use `exec` to call `sleep 10`, and make sure your image contains that command.

## server.shutdown=graceful waits for running requests

**On SIGTERM, Spring Boot stops taking new requests and waits for the running ones, but only until the timeout you set.**

```properties
# the default since Spring Boot 3.4
server.shutdown=graceful
# wait up to 25 seconds for running requests
spring.lifecycle.timeout-per-shutdown-phase=25s
```

- You only need the first property on versions older than 3.4.
- Set the second one yourself. The default is 30 seconds, and its sum with `preStop` must stay below the grace period.
- Readiness switches to `REFUSING_TRAFFIC`. A request still running after 25 seconds is cut off.

If an endpoint takes longer, such as a two-minute report export, turn it into a background job and let the client ask for the result later. Raising the timeout to two minutes makes every deploy slower.

## await-termination waits for @Async tasks still in the queue

**By default, `@Async` tasks still queued at shutdown are dropped without an exception. To run them, turn on `await-termination`.**

| Kind of work | At shutdown |
| --- | --- |
| Running `@Async` and `@Scheduled` tasks | Since Spring 6.1 (Boot 3.2), they get to use the timeout above |
| Tasks still in the queue | Dropped, unless you set `spring.task.execution.shutdown.await-termination=true` and an `await-termination-period`, say 20 seconds |
| Kafka listener | Finishes the batch it is holding, but reading a message twice should still do no harm |
| A job that runs an hour | Split it up and record how far it got |

That wait counts towards the total too. A queue in memory is lost when the machine dies, so anything that must not disappear belongs in a table or a broker. The full shutdown order is in [this question](https://steelreed.com/en/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).

## Docker Compose needs stop_grace_period and an array ENTRYPOINT

**On a VPS, switch Nginx to the new version first, give Docker a longer wait, and let the JVM receive SIGTERM directly.**

1. Point Nginx at the new version, then stop the old container. This step replaces `preStop`.
2. Add `stop_grace_period: 40s` to the compose file, because `docker stop` waits only 10 seconds before it kills.
3. Write `ENTRYPOINT ["java", "-jar", "app.jar"]`.

With `ENTRYPOINT java -jar app.jar`, Docker runs the command through `sh`. In many images `sh` doesn't pass SIGTERM on, which makes all the settings above useless. If your container takes exactly 10 seconds to stop every time, check this line first.

## k6 counts failed requests during a rollout

**Send steady load with k6 while you roll out. You want to see 0 failed requests.**

```bash
k6 run --vus 50 --duration 3m smoke.js &
kubectl rollout restart deployment/order-api
```

| Errors bunch around | Check |
| --- | --- |
| A new pod starting | Readiness says yes too early |
| An old pod stopping | `preStop` and the grace period |

## Exercises

### Exercise 1: An old pod sometimes exits with code 137

You set the graceful shutdown timeout to 30 seconds and `preStop` to 10 seconds, and left everything else at its default. Most deploys are clean, but now and then an old pod ends with exit 137. Why only now and then, and which number do you change?

::::deep[Solution to Exercise 1]
`terminationGracePeriodSeconds` defaults to 30 seconds, and the clock starts when `preStop` starts. After 10 seconds of `preStop`, the app has 20 seconds left, less than the 30 it was promised. Requests normally finish in a few seconds, so nobody notices. On the day one takes more than 20 seconds, time runs out, Kubernetes sends SIGKILL, and you see 137.

Raise the grace period to about 45 seconds, or lower `timeout-per-shutdown-phase` so the total stays under 30. There are a few more things to check on the Kubernetes side, see [deploys that drop no requests](https://steelreed.com/en/interview/devops/zero-downtime-rolling-update-graceful-shutdown/).
::::

## Useful phrases for interviews

- "Graceful shutdown lets in-flight requests finish before the JVM exits."
- "A preStop sleep gives the load balancer time to stop routing to the pod."
- "The grace period must cover preStop plus the shutdown phase, or the pod gets SIGKILL."
- "Running background tasks get the phase timeout; queued ones need await-termination."
- "We proved it by running load during a rollout and seeing zero errors."
