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

At ten in the morning you deploy `order-api`. Kubernetes replaces the pods one by one, the new version has no bugs, and still the dashboard shows a handful of 502s before going quiet. The last deploy did the same. There are few of them and they go away, so nobody opens a ticket, but one of them may have been someone who had just pressed Pay.

The new version has nothing to do with it. Those requests were lost on the old pods, in the half minute between being told to stop and actually exiting. To lose none, an old pod has to shut down in this order:

```mermaid
flowchart LR
  A["Removed from the load balancer"] --> B["Wait a few seconds<br/>preStop"]
  B --> C["SIGTERM: stop accepting,<br/>finish requests"]
  C --> D["Stop background work,<br/>close pools"]
  D --> E["Exit before the<br/>grace period"]
```

## preStop keeps the pod serving until it leaves the load balancer

When a pod is deleted, Kubernetes does two things at the same moment: it tells the container to stop, and it takes the pod out of the Service. That second change has to reach every node and every load balancer, which takes a few seconds. During those seconds new requests still arrive. If the app has already closed its port the connection is refused, and the customer gets a 502.

The fix is to make the pod wait a while before it stops. `preStop` runs before the JVM receives SIGTERM, so for those 10 seconds the app serves as usual, long enough for the nodes and load balancers to remove its address.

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

For the rollout, set `maxUnavailable: 0` and `maxSurge: 1`, so a new pod is ready before an old one goes. `preStop.sleep` needs Kubernetes 1.30 or later. On an older cluster use `exec` to call `sleep 10`, and make sure your image actually contains that command.

## server.shutdown=graceful waits for running requests

After the 10 seconds the JVM receives SIGTERM. Spring Boot switches readiness to `REFUSING_TRAFFIC`, and the web server stops taking new requests and waits for the ones still running.

```properties
# the default since Spring Boot 3.4
server.shutdown=graceful
# wait up to 25 seconds for running requests
spring.lifecycle.timeout-per-shutdown-phase=25s
```

You only need the first property on versions older than 3.4. Set the second one yourself, because the default is 30 seconds and this number has to agree with the next part. A request still running after 25 seconds is cut off. If an endpoint takes longer than that, such as a two-minute report export, turn it into a background job and let the client ask for the result later. Raising the timeout to two minutes only makes every deploy slower.

## await-termination waits for @Async tasks still in the queue

A customer places an order, the app returns 200, and the confirmation email goes to `@Async`. On shutdown, `@Async` and `@Scheduled` follow their own rules. Since Spring 6.1 (Boot 3.2), tasks that are running get to use the timeout above. Tasks still waiting in the queue are dropped, and no exception tells you so. To run the whole queue as well, turn on `spring.task.execution.shutdown.await-termination=true` and give it an `await-termination-period`, say 20 seconds. That wait counts towards the total too.

Even then, a queue in memory is lost when the machine dies, so anything that must not disappear belongs in a table or a broker. A Kafka listener finishes the batch it is holding before it stops, but write it so that reading a message twice does no harm. You can't set a timeout long enough for a job that runs an hour; split it up and record how far it got. The full shutdown order is in [this question](https://steelreed.com/en/interview/spring-boot/spring-boot-graceful-shutdown-what-it-waits-for/).

## Docker Compose needs stop_grace_period and an array ENTRYPOINT

A VPS has no `preStop`, so you do that step yourself: point Nginx at the new version first, then stop the old container. `docker stop` waits only 10 seconds before it kills, so add `stop_grace_period: 40s` to the compose file.

One common mistake makes all the settings above useless. With `ENTRYPOINT java -jar app.jar`, Docker runs the command through `sh`. In many images `sh` receives SIGTERM and doesn't pass it on, so the JVM never learns it is about to be shut down. In the array form, `ENTRYPOINT ["java", "-jar", "app.jar"]`, the signal goes straight to the JVM. If your container takes exactly 10 seconds to stop every time, check this line first.

## k6 counts failed requests during a rollout

You only know the settings work once you have measured them. Use k6 to send steady load to the service and roll out in the middle of it:

```bash
k6 run --vus 50 --duration 3m smoke.js &
kubectl rollout restart deployment/order-api
```

You want to see 0 failed requests. If some remain, compare their timestamps with the pods'. Errors bunched around a new pod starting mean readiness says yes too early. Errors around an old pod stopping send you back to `preStop` and the grace period.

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
