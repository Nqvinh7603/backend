---
title: "Performance testing: load, stress, spike, soak and coordinated omission"
description: "Load, stress, spike, soak and capacity tests told apart; goals derived from SLOs; open versus closed workload models, arrival rate, think time; coordinated omission measured with a JDK 21 experiment (p99 of 2.6 ms becomes 975 ms); throughput, percentiles, USE/RED; k6 and Gatling Java DSL scripts; data, warm-up, finding the bottleneck, reporting results, and when to use JMH."
date: 2026-11-18
area: devops-tooling
level: senior
kind: practice
series: backend-advanced
tags: [performance-testing, load-testing, k6, gatling, coordinated-omission, latency-percentile]
---

A badly designed load test gives nice numbers and a real incident a few weeks later. This post goes from SLOs to the workload model, measuring latency correctly, tools and finding the bottleneck; the coordinated omission section has a JDK 21 experiment with real numbers.

:::summary
- Load: expected traffic; stress: beyond it until it breaks; spike: a sudden jump; soak: moderate load for hours; capacity: the maximum meeting the SLO.
- Goals are numbers from SLOs: "500 req/s, p99 < 300 ms, errors < 0.1%", and the test fails itself when missed.
- Real users arrive in an **open model**; a closed-model tool (N users awaiting responses) cuts load when the server slows.
- Trap #1: **coordinated omission**. A server freezing 1 s every 5 s: closed-model measuring shows p99 **2.6 ms**, correct measuring **975 ms**.
- Read percentiles, never average p99s across instances; RED for services, USE for resources (CPU, pools, threads, locks, GC).

**Picture it:** testing a bridge: load runs rush-hour traffic, stress piles on until it cracks, soak keeps traffic going for a week to find metal fatigue.
:::


::::sheet
### The kinds of test
Pick the test by the **question** it answers, not by the tool. Same script, different load shape over time.

| Kind | Question | Catches |
| --- | --- | --- |
| Load | Does expected load meet SLO? | Performance regressions |
| Stress, spike | What happens past peak, or on a jump? | Ugly failure, slow autoscaling |
| Soak | Does it degrade over 4–24 hours? | Memory, connection leaks |
| Capacity | Max load still within SLO? | The breaking point |

### Targets from the SLO
A target is a sentence with numbers: **"p99 < 300 ms at 450 req/s for 30 minutes, errors < 0.1%"**. Put the thresholds in the script so the pipeline fails on its own.

- Rate: real peak × headroom, 300 × 1.5 = 450
- Mix: 70% list, 20% detail, 10% checkout
- p95, p99 thresholds per endpoint group
- CPU < 70% at peak to leave room for failover

### Open and closed models
**Closed**: N users wait for a response before sending again, so a slow server lowers the load. **Open**: send at a fixed arrival rate, like real Internet users.

```mermaid
flowchart TD
  A["Server slows from 0.1 s to 2 s"] --> B{"Load model?"}
  B -->|closed, 100 users| C["91 drops to 33 req/s"]
  B -->|open| D["Still 500 req/s"]
  C --> E["Hides the overload"]
  D --> F["Exposes queues, timeouts"]
```

### Coordinated omission
A tool that waits for responses **doesn't send** while the server is frozen, so it misses exactly the requests that would wait longest. Fix: measure from when the request **should have been sent**.

| Server stalls 1 s every 5 s | p99 |
| --- | --- |
| Closed, from actual send | 2.6 ms |
| From intended send | 975 ms |

### Measuring and finding bottlenecks
**RED** (Rate, Errors, Duration) for services, **USE** (Utilization, Saturation, Errors) for resources. Step up the load and find what saturates first.

- Low CPU, waiting on `getConnection`: DB pool exhausted
- Latency creeping up in soak: GC, memory leak
- Many `BLOCKED` threads: an application lock
- Low average CPU but high p99: CPU throttling

### Remember
- Read percentiles, not averages.
- Merge histograms, then compute p99; never average p99s.
- Production-sized environment and data; drop warm-up minutes.
- JMH measures a function; a load test measures the system.
### Interview points
- What's coordinated omission? → The tool stops sending during stalls, missing bad samples.
- Open or closed model? → Open for Internet traffic, closed for fixed clients.
- Stuck at 800 req/s, CPU 40%? → Look for saturation: pool, threads, locks, throttling.
### Common mistakes
- Closed model for a public API: pretty p99, users waiting a full second.
- The load generator is the bottleneck: idle server, k6 reports `dropped_iterations`.
- Small data, fixed ids that fit in cache, giving fake good numbers.
::::

## 1. Five kinds of test, each answering one question

**Key idea:** pick the kind of test from the question, not the tool; same script, only the load shape changes.

| Kind | Question | Load |
| --- | --- | --- |
| Smoke | Does the script work? | Tiny, 1–2 minutes |
| Load | Does expected traffic meet the SLO? | To peak, hold 15–60 minutes |
| Stress | How does it fail beyond peak? | Past peak until errors |
| Spike | What if traffic jumps? | 5–10× instantly |
| Soak (endurance) | Does it degrade over time? | 70–80% of peak, 4–24 hours |
| Capacity (breakpoint) | What's the most within SLO? | Step up |

A good stress result fails gracefully: quick 503s, then recovery ([timeouts and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)).

::::deep[What each kind of test catches]
| Kind | Catches |
| --- | --- |
| Smoke | Broken script, broken environment |
| Load | Performance regressions, misconfiguration |
| Stress | Failure mode, whether it recovers, timeouts, retry storms |
| Spike | Low to peak within seconds: slow autoscaling, cold pools, full queues |
| Soak | Memory leaks, connection leaks, full disks |
| Capacity | Each step held a few minutes; breaking point, the first resource to run out |

Bad failure: every request hanging until the service dies.
::::

## 2. Goals start from the SLO

**Key idea:** without numbers there is no pass or fail.

- **Rate:** the real peak (not the daily average) × a safety factor: 300 req/s × 1.5 = 450 req/s; without data, [estimate](/en/posts/uoc-luong-back-of-the-envelope).
- **Mix:** 70% listings, 20% details, 10% orders.
- **Thresholds:** p95, p99 per endpoint group, error rate, CPU < 70% at peak.

A real goal: "p99 < 300 ms at 450 req/s for 30 minutes, errors < 0.1%", written into the script so the pipeline fails on its own.

::::deep[Goal-setting details]
- A goal is a sentence with numbers and conditions, from the SLO and real traffic: arrival rate, request mix, latency percentiles, error rate. "Handles load well" is not a goal.
- The peak comes from production metrics. Testing a single endpoint measures a different system.
- CPU < 70% at peak leaves room for failover.
::::

## 3. Workload models: open and closed

**Key idea:** closed cuts load itself when the server slows; open sends at a fixed rate like real users. Test public APIs with open.

```mermaid
flowchart LR
    subgraph Closed["Closed: fixed N users"]
        U[Virtual user] -->|send| S1[Server]
        S1 -->|response| U
        U -->|think time| U
    end
    subgraph Open["Open: fixed arrival rate"]
        A[Schedule: 500 req/s] -->|send on time| S2[Server]
        S2 -->|response whenever it comes| X[Record latency]
    end
```

Closed: throughput = N / (response + think time). 100 users, 1 s think, 0.1 s responses: ~91 req/s; slowed to 2 s: 33 req/s.

:::tradeoff[Open model or closed model]{level=senior}
| Model | Matches | Note |
| --- | --- | --- |
| **Open** | Internet traffic | Needs enough spare VUs (virtual users) |
| **Closed** | A fixed number of clients (workers, batch jobs) | Hides overload |

You can mix: sessions arrive open, think time inside each session.
:::

::::deep[Why the closed model hides overload]
- Open exposes queues and timeouts under overload; with too few VUs requests get dropped. Closed is easy to set up; it also matches another service's connection pool, a bounded set of internal users, queue workers.

Closed drops load exactly when it should be piling up. Each closed-model virtual user sends, waits for the response, pauses (think time) and sends again. Open sends regardless of responses; Internet users don't know the server is slow.
::::

## 4. Coordinated omission: systematically wrong measurements

**Key idea:** a tool that waits for responses **doesn't send** while the server is frozen, so it misses exactly the requests that would wait longest. Fix: measure from when the request **should have been sent**, or use an open model.

The experiment: the JDK's `HttpServer`, ~1 ms per request, freezing 1 second every 5 seconds (like a GC pause). Load: 200 req/s for 20 seconds (4,000 requests), 3-second warm-up.

| Measurement (ms) | avg | p99 | max |
| --- | --- | --- | --- |
| Closed, from actual send | **2.76** | **2.63** | 1,007 |
| Closed, from intended send | 147.6 | **974.7** | 1,007 |
| Open (virtual threads) | 106.8 | **956.9** | 1,011 |

The first method records one slow sample per stall (~0.1% of samples), so p99 looks great while users wait up to a second. The 148 ms average is meaningless too: most requests take 2–3 ms.

::::deep[Experiment source code and commands]
| Measurement (ms) | avg | p50 | p90 | p99 | p99.9 | max |
| --- | --- | --- | --- | --- | --- | --- |
| Closed, from actual send | **2.76** | 1.72 | 2.11 | **2.63** | 1,002 | 1,007 |
| Closed, from intended send | 147.6 | 2.51 | 666.9 | **974.7** | 1,003 | 1,007 |
| Open (virtual threads), from intended send | 106.8 | 2.73 | 521.7 | **956.9** | 1,003 | 1,011 |

```java
// StallServer.java: ~1 ms per request, freezes for 1 s every 5 s
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.util.concurrent.Executors;

public class StallServer {
    static final Object LOCK = new Object();
    public static void main(String[] args) throws Exception {
        HttpServer s = HttpServer.create(new InetSocketAddress(8080), 1024);
        s.createContext("/", ex -> {
            synchronized (LOCK) { }               // blocks during a stall
            try { Thread.sleep(1); } catch (InterruptedException e) { }
            byte[] body = "ok".getBytes();
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        s.setExecutor(Executors.newFixedThreadPool(8));
        s.start();
        Thread.ofPlatform().daemon().start(() -> {
            while (true) {
                try { Thread.sleep(5000); synchronized (LOCK) { Thread.sleep(1000); } }
                catch (InterruptedException e) { return; }
            }
        });
    }
}
```

```java
// LoadGen.java: java LoadGen closed|open <rps> <seconds>
import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.locks.LockSupport;

public class LoadGen {
    public static void main(String[] a) throws Exception {
        String mode = a[0]; int rps = Integer.parseInt(a[1]); int secs = Integer.parseInt(a[2]);
        HttpClient c = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).build();
        HttpRequest req = HttpRequest.newBuilder(URI.create("http://localhost:8080/")).build();
        long interval = 1_000_000_000L / rps;
        long wEnd = System.nanoTime() + 3_000_000_000L;            // 3 s warm-up
        while (System.nanoTime() < wEnd) c.send(req, HttpResponse.BodyHandlers.discarding());
        long total = (long) rps * secs, start = System.nanoTime();
        if (mode.equals("closed")) {
            List<Long> naive = new ArrayList<>(), corrected = new ArrayList<>();
            for (long i = 0; i < total; i++) {
                long intended = start + i * interval;
                long now;
                while ((now = System.nanoTime()) < intended) LockSupport.parkNanos(intended - now);
                long sent = System.nanoTime();
                c.send(req, HttpResponse.BodyHandlers.discarding()); // waits for the response: closed
                long done = System.nanoTime();
                naive.add(done - sent);          // suffers from coordinated omission
                corrected.add(done - intended);  // includes the time it should already have been sent
            }
            report("closed, from actual send", naive);
            report("closed, from intended send", corrected);
        } else {
            Queue<Long> lat = new ConcurrentLinkedQueue<>();
            CountDownLatch done = new CountDownLatch((int) total);
            for (long i = 0; i < total; i++) {
                long intended = start + i * interval;
                long now;
                while ((now = System.nanoTime()) < intended) LockSupport.parkNanos(intended - now);
                Thread.startVirtualThread(() -> {                  // doesn't wait: open
                    try { c.send(req, HttpResponse.BodyHandlers.discarding()); } catch (Exception e) { }
                    lat.add(System.nanoTime() - intended); done.countDown();
                });
            }
            done.await();
            report("open, from intended send", new ArrayList<>(lat));
        }
    }
    static void report(String name, List<Long> ns) {
        long[] v = ns.stream().mapToLong(Long::longValue).sorted().toArray();
        System.out.printf("%-28s n=%d avg=%.2f p50=%.2f p90=%.2f p99=%.2f p99.9=%.2f max=%.2f ms%n",
            name, v.length, Arrays.stream(v).average().orElse(0) / 1e6,
            p(v, 50), p(v, 90), p(v, 99), p(v, 99.9), v[v.length - 1] / 1e6);
    }
    static double p(long[] v, double q) { return v[(int) Math.ceil(q / 100 * v.length) - 1] / 1e6; }
}
```

```text
$ javac -d out StallServer.java LoadGen.java && java -cp out StallServer &
$ java -cp out LoadGen closed 200 20
closed, from actual send     n=4000 avg=2.76 p50=1.72 p90=2.11 p99=2.63 p99.9=1002.16 max=1006.61 ms
closed, from intended send   n=4000 avg=147.62 p50=2.51 p90=666.90 p99=974.67 p99.9=1003.20 max=1007.32 ms
$ java -cp out LoadGen open 200 20
open, from intended send     n=4000 avg=106.82 p50=2.73 p90=521.70 p99=956.94 p99.9=1003.32 max=1010.65 ms
```

The corrected closed run has a higher p90 than the open run (667 versus 522 ms). The reason: after each stall a single thread must catch up on about 200 requests back to back, ~1.7 ms each, so the catch-up itself queues. The open run catches up in parallel, with 8 server threads working at once.

The name comes from Gil Tene: the tool "coordinates" with the server to skip the bad samples. Machine: Apple M4 with 10 cores, macOS 27.2, JDK 21.0.13, client and server on the same machine; three runs (the last one with exactly the code in this post) differed by under 3%. The open model gives p90 ≈ 0.52 s, matching theory: the server is frozen about 20% of the time, and requests arriving then wait anywhere from 0 to 1 s, evenly spread. No request looks like the 148 ms average; the rest take hundreds of ms. The stall simulates a GC pause or a long lock.
::::

:::pitfall[A closed-model tool reports a great p99 while users wait a full second]{level=senior}
Signs: throughput below target while latency looks fine, or a huge max with a tiny p99. Use an open model (k6 `constant-arrival-rate`, Gatling `injectOpen`, JMeter's Open Model Thread Group) or wrk2 (which corrects coordinated omission), and always compare achieved throughput with the target.
:::

## 5. What to measure: throughput, percentiles, errors and saturation

**Key idea:** four numbers per load step: achieved throughput, p50/p95/p99, error rate, resource saturation.

- **RED** (per endpoint): Rate, Errors (including client-side timeouts), Duration.
- **USE** (per resource): Utilization, Saturation (work **waiting**), Errors.

Saturation warns earlier than utilization: response time ≈ service time / (1 − utilization), 5× at 80% busy, 10× at 90%.

:::pitfall[Averaging the p99 of several instances]{level=mid}
The average of 10 pods' p99s is not the service's p99. Merge **histograms** first: Prometheus `histogram_quantile` over summed buckets, or Micrometer's `publishPercentileHistogram`.
:::

::::deep[RED, USE and Little's law]
RED describes the service from the user's side (Rate is req/s, Duration the latency distribution); USE describes each resource inside (Utilization is % busy; Saturation is the run queue, requests waiting for a connection, threads waiting for a lock). Latency shoots up at the "knee" before CPU hits 100% (the formula above is for a simple M/M/1 queue). Histograms are bucket counts. Percentiles can't be added or averaged; don't use per-pod precomputed percentiles.

:::til[Little's law cross-checks your numbers]{level=mid}
L = λ × W holds for any stable system. 400 req/s at 50 ms average latency means 20 requests in flight on average. If the server has 200 threads that are always busy, the numbers contradict each other: there is a hidden queue somewhere, or the tool is measuring wrong. It also sizes pools: connections needed ≈ query rate × connection hold time.
:::
::::

## 6. Tools: k6, Gatling, JMeter

**Key idea:** k6 (JavaScript) is compact for APIs and CI; Gatling (Java/Kotlin/Scala DSL) suits Java teams and has good HTML reports; JMeter (GUI, XML) covers many protocols but defaults to a closed model.

```javascript
// k6: open model at 450 req/s for 30 minutes, fails if the SLO is missed
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    peak: {
      executor: 'constant-arrival-rate',  // open model
      rate: 450, timeUnit: '1s', duration: '30m',
      preAllocatedVUs: 200, maxVUs: 1000, // too few VUs and iterations are dropped (dropped_iterations)
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{name:listProducts}': ['p(95)<150', 'p(99)<300'],
    dropped_iterations: ['count<1'],      // the target load was really generated
  },
};

export default function () {
  const page = Math.floor(Math.random() * 50);
  const res = http.get(`${__ENV.BASE_URL}/products?page=${page}`, { tags: { name: 'listProducts' } });
  check(res, { 'status 200': (r) => r.status === 200 });
}
```

::::deep[Tool comparison and a Gatling Java DSL sketch]
| Tool | Scripts in | Open model | Strengths | Weaknesses |
| --- | --- | --- | --- | --- |
| k6 | JavaScript | `constant-arrival-rate`, `ramping-arrival-rate` | Compact, thresholds as pass/fail, CI-friendly | Can't use Java libraries in scripts |
| Gatling | Java, Kotlin, Scala DSL | `injectOpen` (and `injectClosed`) | Same language as the team, nice reports, resource-efficient | A DSL to learn, built with Maven/Gradle |
| JMeter | GUI, saved as XML | Open Model Thread Group (since 5.5) | Many protocols (JDBC, JMS), large community | XML is hard to review, resource-hungry |

```java
import static io.gatling.javaapi.core.CoreDsl.*;
import static io.gatling.javaapi.http.HttpDsl.*;

import io.gatling.javaapi.core.*;
import io.gatling.javaapi.http.*;
import java.time.Duration;

public class ProductSimulation extends Simulation {

    HttpProtocolBuilder httpProtocol = http
        .baseUrl(System.getProperty("baseUrl", "http://localhost:8080"))
        .acceptHeader("application/json");

    FeederBuilder<String> users = csv("users.csv").random();   // realistic data, not one repeated id

    ScenarioBuilder browse = scenario("browse then view")
        .feed(users)
        .exec(http("listProducts").get("/products?page=#{page}").check(status().is(200)))
        .pause(Duration.ofSeconds(1), Duration.ofSeconds(3))     // think time within a session
        .exec(http("productDetail").get("/products/#{productId}").check(status().is(200)));

    {
        setUp(browse.injectOpen(                                 // open model: sessions arrive at a rate
                rampUsersPerSec(10).to(200).during(Duration.ofMinutes(2)),
                constantUsersPerSec(200).during(Duration.ofMinutes(30))))
            .protocols(httpProtocol)
            .assertions(
                global().responseTime().percentile(99.0).lt(300),
                global().failedRequests().percent().lt(0.1));
    }
}
```

`injectOpen` controls the arrival rate of **sessions**; inside a session, requests still follow one another like a real user. This script was not run while writing the post (no Gatling project was set up); the API was checked against the Gatling docs.
::::

## 7. Environment, data and warm-up

**Key idea:** configuration, data and access patterns must match production; small data fits in cache and gives fake good numbers.

- **Environment:** same machine type, CPU/memory limits, pod count, pools ([the JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm)); third parties become stubs with realistic latency.
- **Data:** a production-sized database, a realistic distribution, random ids from a feeder.
- **Warm-up:** drop the first few minutes, but measure cold start separately ([deploy](/en/posts/chien-luoc-deploy-rolling-blue-green-canary), autoscaling).

:::pitfall[The load generator is the bottleneck, not the server]{level=mid}
The server is idle, throughput won't grow, k6 reports `dropped_iterations`. Run it on its own machine, watch its CPU, spread it over several machines, try an empty endpoint to learn the tool's ceiling.
:::

::::deep[Environment, data and warm-up details]
- Third parties such as payments, SMS. Realistic distribution: a few customers with huge order histories.
- Cold start is when new pods take traffic.
- A generator that runs out of CPU or network ports caps throughput and adds its own latency.

The JVM is slow at first (interpreted, then compiled gradually by the C1 and C2 JITs), and caches and pools are cold. One fixed id instead of a feeder fits entirely in cache.
::::

## 8. Finding the bottleneck

**Key idea:** raise the load step by step and find the **first resource to saturate**: its queue grows when throughput stops growing.

| Symptom | Suspect |
| --- | --- |
| Low CPU, threads waiting in `getConnection` | DB pool exhausted |
| Soak: latency creeping up | GC, memory leak |
| Throughput flat, thread pool full | Too few threads, blocking calls |
| Many threads `BLOCKED` | Lock in the application |
| High DB CPU, lock waits | Slow SQL, N+1, row locks |
| Low average CPU, high p99 | Throttled by the CPU limit |
| No idea which service is slow | One hop in the call chain |

Fix one thing at a time and measure again; a bottleneck that moves is progress.

::::deep[Confirming each bottleneck]
| Symptom | Suspect | Confirm with | Read more |
| --- | --- | --- | --- |
| Low CPU, rising latency, threads waiting in `getConnection` | DB connection pool exhausted | `hikaricp.connections.pending`, acquire time | [Pool sizing](/en/posts/uoc-luong-back-of-the-envelope) |
| Latency creeping up in a soak, with sudden jumps | GC, memory leak | GC log, JFR, heap after each full GC | [The JVM in containers](/en/posts/bo-nho-ao-page-cache-va-jvm) |
| Throughput flat, thread pool full | Too few threads, blocking calls | Thread dump (`jcmd <pid> Thread.print`) | [Thread pools and virtual threads](/en/posts/executorservice-va-virtual-thread) |
| Many threads `BLOCKED` on one monitor | Lock in the application | Thread dump, JFR lock profiling | [Race conditions and deadlocks](/en/posts/race-condition-volatile-deadlock) |
| High DB CPU or lock waits | Slow SQL, N+1, row locks | `EXPLAIN ANALYZE`, slow log, `data_locks` | [EXPLAIN ANALYZE](/en/posts/explain-analyze-postgres-thuc-hanh), [InnoDB locks](/en/posts/innodb-lock-va-data-locks) |
| Low average CPU but high p99 | Throttled by the CPU limit | `nr_throttled` in the cgroup | [CPU quota](/en/posts/he-dieu-hanh-kernel-process-thread) |
| No idea which service is slow | One hop in the call chain | Traces of slow requests | [Distributed tracing](/en/posts/distributed-tracing-opentelemetry) |

Soak latency may show sudden jumps; `BLOCKED` threads usually wait on one monitor.
::::

## 9. Reporting results, and JMH

**Key idea:** a report must let someone else rerun and compare; JMH answers a different question: which code is faster inside one JVM.

:::tradeoff[JMH or a load test]{level=senior}
| | JMH (Java Microbenchmark Harness) | Load test |
| --- | --- | --- |
| Measures | One method in one JVM | The whole system under load |
| Good for | Choosing between two implementations | SLO and capacity |
| Blind to | Network, database, locks, GC under real load | Differences between two ways to write a method |

A 30% gain in JMH may not move p99 if that method is 2% of request time: profile first.
:::

::::deep[A report template, a JMH skeleton and common mistakes]
A results report template (so others can rerun and compare):

1. Goal and thresholds (from the SLO), and a one-sentence pass/fail verdict.
2. Environment: versions, configuration, pod count, data size, where the load generator ran.
3. Workload model: open or closed, request mix, warm-up and hold durations.
4. A table per step: achieved req/s, p50/p95/p99/max, error rate, CPU, pools, GC.
5. The bottleneck, evidence (charts, thread dumps), recommendations, and comparison with the previous run.

```java
@BenchmarkMode(Mode.AverageTime)
@OutputTimeUnit(TimeUnit.NANOSECONDS)
@Warmup(iterations = 5, time = 1)
@Measurement(iterations = 5, time = 1)
@Fork(2)                                  // fresh JVMs, no interference between benchmarks
@State(Scope.Benchmark)
public class ParseBenchmark {
    String input = "2026-11-18T10:15:30Z";

    @Benchmark
    public Instant parse() {              // return the result so the JIT can't remove the code
        return Instant.parse(input);
    }

    @Benchmark
    public void parseIntoBlackhole(Blackhole bh) {
        bh.consume(Instant.parse(input));
    }
}
```

JMH handles warm-up, forking and keeping the JIT from deleting your code; good for choosing a parser, an algorithm, a data structure. A load test answers SLO and capacity questions but is too coarse to compare two ways of writing a method. Profile first, then microbenchmark.

Common mistakes: timing a loop yourself with `System.nanoTime()` (warm-up and dead code elimination bite), a constant input the JIT folds away (constant folding), a single fork. This is a reference skeleton and was not run while writing the post.
::::

## Exercises

### Exercise 1: A closed model lowers its own load

A closed-model tool runs 50 virtual users with 1 s think time. Responses normally take 200 ms. During an incident, they take 2 s. What throughput does the tool generate before and during the incident? What would real production traffic (open model, 40 req/s) see during that incident?

::::deep[Solution to Exercise 1]
- Before: throughput = N / (R + Z) = 50 / (0.2 + 1) ≈ **41.7 req/s**.
- During: 50 / (2 + 1) ≈ **16.7 req/s**. The tool cuts its load by 60% exactly when the server is weak, so the server may "recover" and the report looks comfortable.
- Production: users keep arriving at 40 req/s. If the server is slow because it's overloaded, it can't keep up with 40 req/s, the queue grows without end, latency rises until timeouts, and client retries add even more load. If the server could hold 2 s, Little's law gives 40 × 2 = 80 requests in flight, more than the 50 the tool generates. The test measured a lighter load than reality.
- Lesson: to learn how the system behaves under overload, use an open model with a fixed `rate`, and watch how many requests are waiting.
::::

### Exercise 2: Write a load generator without coordinated omission

Write a Java 21 load generator that sends exactly 200 req/s and records correct latency even while the server is frozen. Run it against a server that simulates stalls and compare with the naive measurement.

::::deep[Solution to Exercise 2]
The solution is `LoadGen` from section 4. Three key points:

1. Each request has an **intended time** `start + i × interval`, computed up front, independent of whether the previous request has finished.
2. Latency = response time − intended time (not the actual send time).
3. To keep the schedule while the server is slow, each request runs on its own virtual thread; requests in flight during a stall ≈ 200 req/s × 1 s = 200 (Little's law), which virtual threads handle easily.

The measured results are in the section 4 table: the naive p99 = 2.63 ms, the correct p99 ≈ 957–975 ms. A production version should record into HdrHistogram (which has `recordValueWithExpectedInterval` to correct coordinated omission) instead of a list of `Long`.
::::

## Remember

- [ ] Say what question each kind of test (load, stress, spike, soak, capacity) answers.
- [ ] Write a numeric goal from the SLO and turn it into thresholds that fail on their own.
- [ ] Explain why a closed model hides overload.
- [ ] Explain coordinated omission with numbers, and how to fix it.
- [ ] Never average p99s; merge histograms first.
- [ ] From a symptom, name the suspected resource and the tool that confirms it.

Further reading for the AI era: [Evaluating LLM output](/en/posts/danh-gia-output-llm), measuring quality, tokens and latency of a new prompt before merging.

## Useful phrases for interviews

- "We test public APIs with an open model, because users keep arriving even when the server slows down."
- "A closed-model test quietly lowers the load exactly when the system is struggling."
- "Our old numbers suffered from coordinated omission: p99 was two milliseconds while users waited a full second."
- "The goal comes straight from the SLO: four hundred fifty requests per second with p99 under three hundred milliseconds."
- "Percentiles can't be averaged across pods; we aggregate histograms instead."
- "RED tells us how the service looks from outside; USE tells us which resource is saturated."
- "Throughput plateaued while CPU sat at forty percent, so we went looking for a queue."
- "We discard the warm-up minutes, but we measure cold start separately because that's what new pods see."
- "JMH is for comparing two implementations; it says nothing about the system under load."
- "The bottleneck moved from the connection pool to the database, which is progress."

---

Self-compiled notes from official documentation and hands-on practice.
