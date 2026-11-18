---
title: "The Twelve-Factor App: 12 principles for cloud-ready services, applied to Spring Boot and Kubernetes"
description: "A walk through the twelve factors from 12factor.net with Java 21, Spring Boot 3, Docker and Kubernetes: config in the environment, build/release/run, stateless processes, graceful shutdown tested with SIGTERM, logs to stdout, migrations as admin processes, and what has aged after more than a decade."
date: 2026-11-18
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [twelve-factor, cloud-native, externalized-config, graceful-shutdown, stateless-service]
---

Take the same kind of Spring Boot app: one team scales it from 2 to 20 pods in a minute and rolls back in 30 seconds; another rebuilds the jar for every environment, edits config by hand on the server, and worries about losing sessions every time it scales. The difference usually lies in how the application is written, not in the tooling.

**The Twelve-Factor App** is a set of 12 principles written in 2011 by Adam Wiggins and other Heroku engineers, distilled from running hundreds of thousands of apps on Heroku. Since November 2024 it has been open source and community-maintained. More than a decade on, most of the principles are still the foundation of Docker, Kubernetes and every cloud platform: a container image that runs unchanged in every environment is a twelve-factor app.

This post goes through each factor: what it says, how to apply it with Java 21 + Spring Boot 3 + Docker + Kubernetes, the usual mistakes, and where it needs a modern reading. There's a small JDK-only Java app to try config from the environment and graceful shutdown, which I ran on JDK 21.

## Overview

| # | Factor | In one line |
| --- | --- | --- |
| I | Codebase | One codebase tracked in revision control, many deploys |
| II | Dependencies | Explicitly declare and isolate dependencies |
| III | Config | Store config in the environment |
| IV | Backing services | Treat backing services as attached resources |
| V | Build, release, run | Strictly separate build and run stages |
| VI | Processes | Execute the app as one or more stateless processes |
| VII | Port binding | Export services via port binding |
| VIII | Concurrency | Scale out via the process model |
| IX | Disposability | Fast startup and graceful shutdown |
| X | Dev/prod parity | Keep development, staging and production as similar as possible |
| XI | Logs | Treat logs as event streams |
| XII | Admin processes | Run admin tasks as one-off processes |

## I. Codebase: one codebase, many deploys

One app = one repo (or one clearly bounded directory in a monorepo). Staging, production and developer machines are all **deploys** of the same codebase, possibly at different commits. If several apps share code, extract it into a versioned library instead of copying it.

A sign you're breaking it: several repos that together form "one app" and always have to be deployed together (really a distributed monolith).

## II. Dependencies: declare and isolate

Every dependency is declared in `pom.xml`/`build.gradle` with a pinned version, and the build never relies on whatever happens to be installed. In Java, Maven and Gradle make this almost the default, but things still slip through: system tools used at runtime (`curl`, fonts, ImageMagick) that aren't in the image; dynamic versions (`LATEST`, `+` in Gradle) that make today's build differ from yesterday's (use the wrapper and lock files); "whatever JDK is on the server" instead of one named in the image (`eclipse-temurin:21-jre`). A container image is the most thorough isolation there is.

## III. Config: store it in the environment

**Config** is everything that varies between deploys: database URLs, credentials for external services, host names, per-environment feature flags. Not config: internal wiring that's the same everywhere (which bean is injected where, which route maps to which controller).

12factor.net's litmus test: **could you open-source the repo right now without leaking any credentials?**

12factor.net argues against two approaches: constants in code, and config grouped into named "environments" (`dev`, `test`, `prod`), because each new deploy (staging-2, a developer's machine, a demo environment for a client) needs yet another group and the combinations quickly become unmanageable. Each setting should be independent and set per deploy.

Spring Boot fits this well thanks to relaxed binding: `spring.datasource.url` can come from the environment variable `SPRING_DATASOURCE_URL`, `app.payment.timeout` from `APP_PAYMENT_TIMEOUT`.

```yaml
# application.yml: safe defaults for local runs, production overrides via env
spring:
  datasource:
    url: ${DATABASE_URL:jdbc:postgresql://localhost:5432/booking}
    username: ${DATABASE_USER:booking}
    password: ${DATABASE_PASSWORD:}
app:
  payment:
    timeout: ${PAYMENT_TIMEOUT:5s}
```

```java
// Bind config to a record and validate at startup: missing values mean no start
@Validated
@ConfigurationProperties("app.payment")
record PaymentProperties(@NotNull URI baseUrl, @NotNull Duration timeout, @NotBlank String secretKey) {}
```

:::pitfall[An `application-prod.yml` with production URLs and passwords lives in the repo]{level=mid}
Per-environment profiles bring two problems. Production passwords in Git are available to anyone who can read the repo, and deleting them later leaves them in the commit history. The image also becomes tied to environments: adding staging-2 means adding a file and rebuilding. Keep profiles for differences in **behaviour** (switching a group of beans on or off) if you really need them; pass per-deploy values through environment variables, ConfigMaps and Secrets, and passwords through a secret manager. Add a secret-scanning step (gitleaks, GitHub secret scanning) to CI.
:::

:::tradeoff[Environment variables vs a secret manager for sensitive values]{level=senior}
- **Environment variables** (the original twelve-factor answer): simple, readable from any language, hard to commit by accident. Downsides: they leak through `/proc/<pid>/environ`, `docker inspect`, `kubectl describe`, and `/actuator/env` if it's exposed; every child process inherits them; changing one needs a restart.
- **A secret manager** (Vault, AWS Secrets Manager, GCP Secret Manager), mounted as files through Kubernetes Secrets or a CSI driver: access control, auditing, automatic rotation, reloading without a restart. Downsides: one more startup dependency and more complex setup.
- What I do: plain config through env/ConfigMaps; secrets mounted as files (Spring Boot reads them with `spring.config.import=configtree:/run/secrets/`) or fetched from a secret manager. The spirit of factor III still holds: config is separate from code and image; "the environment" is just broader than environment variables now.
:::

## IV. Backing services: attached resources

Databases, Redis, Kafka, SMTP, S3 and third-party APIs are all **backing services**, located through URLs and credentials in config. The code makes no distinction between services you run and services you rent: moving from self-hosted PostgreSQL to RDS is a change of `DATABASE_URL`, not of code.

The consequence: the app has to cope with backing services being slow or unreachable (timeouts, bounded retries, circuit breakers, health checks that tell "I'm dead" apart from "the database is dead").

## V. Build, release, run: three separate stages

- **Build**: turn the code at one commit into a runnable artifact (a jar, then an image). Done in CI.
- **Release**: artifact + one environment's config = a release with a fixed id (v42). Releases are immutable; any change creates a new one.
- **Run**: start processes from a release.

In practice:

- The image is built **once** and promoted through every environment (dev → staging → prod). Never rebuild for production: what runs in production must be exactly what was tested in staging.
- Tag images by commit SHA or version (`booking:a1b2c3`), never deploy `latest`, or you can't tell what production is running and rollbacks are guesswork.
- Rollback = rerun the previous release (old image + old config). Kubernetes does it with `kubectl rollout undo`; GitOps (Argo CD, Flux) keeps releases as commits in a config repo.

## VI. Processes: stateless, share-nothing

The app's processes hold no state that has to outlive a request. Anything that must persist goes to a backing service. Local memory and disk are only a short-lived cache within one request (processing an uploaded file before pushing it to S3, say), and the app never assumes a later request will see it, because the next request will almost certainly hit a different process.

Common violations in Spring Boot:

- `HttpSession` stored in Tomcat's memory, with sticky sessions on the load balancer as the "fix". 12factor.net calls sticky sessions a violation outright. Use stateless tokens (JWT) or Spring Session with Redis.
- Uploads saved to `/tmp/uploads` and read back by a later request.
- A local cache (Caffeine) treated as a data source rather than a cache: one copy per pod, drifting apart.
- `@Scheduled` in a web app: scale to 5 pods and the job runs 5 times.

:::pitfall[`@Scheduled` runs on every replica once you scale out]{level=mid}
A scheduled job declared with `@Scheduled` in a web app runs in **every** process. Scale from 1 to 5 pods and the report goes out 5 times, the refund is paid 5 times. Fixes: split it into its own process type (a worker Deployment with 1 replica, or a Kubernetes CronJob), or use a distributed lock for the job (ShedLock on a DB table), and above all make the job idempotent, because even with a lock an expired lease can let two copies overlap.
:::

## VII. Port binding: bring your own server

A twelve-factor app is **self-contained**: it embeds its web server and binds a port, rather than being deployed into an existing web server. Spring Boot with embedded Tomcat/Jetty/Netty is exactly this model (quite unlike the era of WARs deployed into a shared Tomcat). The port comes from config (`server.port=${PORT:8080}`), and one app can become another app's backing service simply through a URL.

Put Actuator on its own port (`management.server.port=8081`) so health checks and metrics aren't exposed to the Internet alongside the API.

## VIII. Concurrency: scale out with processes

Work is divided by **process type** (`web` handles HTTP, `worker` drains queues), and each type scales independently by adding processes. The app doesn't daemonise itself or write PID files; process management belongs to the platform. On Kubernetes: each type is a Deployment from **the same image** with a different command, scaled with `replicas` or an HPA.

:::tradeoff[Scale with threads inside one JVM, or with more processes]{level=mid}
- **Inside the process**: thread pools and Java 21 virtual threads use one machine well, share heap and caches, and have little overhead. But you're capped by one machine, one JVM crash takes everything down, and a GC pause hits every request in that process.
- **More processes** (twelve-factor): near-linear scaling across machines, good fault tolerance, each kind of work scaled on its own. The cost: each JVM takes a few hundred MB, startup takes time, local caches are duplicated.
- Twelve-factor doesn't forbid threads: it says the process is the unit you **scale out** with. In practice: virtual threads or a sensible pool inside each process, and the number of processes (pods) driven by load. Split web and worker into separate Deployments so heavy background work doesn't compete for CPU with user requests.
:::

## IX. Disposability: fast startup, graceful shutdown

Processes can be started or stopped at any moment: deploys, scaling, nodes being reclaimed. So:

- **Start fast** (seconds), so scaling and deploys are quick. For Spring Boot: selective lazy initialisation, trimming unused auto-configuration, Class Data Sharing (CDS) or CRaC, native image if you really need it.
- **Shut down gracefully on SIGTERM**: a web process stops accepting new connections, finishes in-flight requests, then exits. A worker returns its current job to the queue (NACK, don't commit the offset).
- **Survive sudden death**: machines lose power and processes get `SIGKILL`ed. Jobs must be **reentrant**: wrapped in a transaction or idempotent so rerunning them is safe (see [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan)).

The test app below uses only the JDK: it reads config from the environment and refuses to start if something's missing, binds the port from `PORT`, logs JSON to stdout, and on SIGTERM reports "not ready" and waits for in-flight requests before stopping.

```java
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class App {

    /** All config comes from the environment and is validated once at startup. */
    record Config(int port, URI databaseUrl, Duration shutdownGrace) {
        static Config fromEnv(Map<String, String> env) {
            List<String> errors = new ArrayList<>();
            int port = 8080;
            try { port = Integer.parseInt(env.getOrDefault("PORT", "8080")); }
            catch (NumberFormatException e) { errors.add("PORT must be a number"); }
            String db = env.get("DATABASE_URL");
            if (db == null || db.isBlank()) errors.add("DATABASE_URL is required");
            Duration grace = Duration.parse(env.getOrDefault("SHUTDOWN_GRACE", "PT20S"));
            if (!errors.isEmpty()) throw new IllegalStateException("Invalid config: " + errors);
            return new Config(port, URI.create(db), grace);
        }

        @Override public String toString() {          // never log credentials
            return "Config[port=" + port + ", db=" + databaseUrl.getHost() + ", grace=" + shutdownGrace + "]";
        }
    }

    public static void main(String[] args) throws Exception {
        Config config = Config.fromEnv(System.getenv());
        log("starting " + config);

        AtomicBoolean ready = new AtomicBoolean(false);
        HttpServer server = HttpServer.create(new InetSocketAddress(config.port()), 0);
        server.setExecutor(Executors.newVirtualThreadPerTaskExecutor());
        server.createContext("/ready", ex -> {
            ex.sendResponseHeaders(ready.get() ? 200 : 503, -1);
            ex.close();
        });
        server.createContext("/work", ex -> {          // simulates a request that takes 2 seconds
            try { Thread.sleep(2000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            byte[] body = "done\n".getBytes();
            ex.sendResponseHeaders(200, body.length);
            ex.getResponseBody().write(body);
            ex.close();
        });
        server.start();
        ready.set(true);
        log("listening on :" + config.port());

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            log("SIGTERM received, failing readiness and draining");
            ready.set(false);
            // stop(n): refuse new exchanges, wait up to n seconds for in-flight ones
            server.stop((int) config.shutdownGrace().toSeconds());
            log("stopped cleanly");
        }));
    }

    static void log(String msg) {                       // logs are an event stream on stdout
        System.out.println("{\"ts\":\"" + Instant.now() + "\",\"msg\":\"" + msg + "\"}");
    }
}
```

Test run: with bad config it stops immediately, with one error listing every problem:

```text
$ PORT=abc java App.java
Exception in thread "main" java.lang.IllegalStateException: Invalid config: [PORT must be a number, DATABASE_URL is required]
```

With valid config, I sent a `/work` request (2 seconds) and ran `kill -TERM` 0.3 seconds later:

```text
{"ts":"...33.521Z","msg":"starting Config[port=18081, db=db.internal, grace=PT5S]"}
{"ts":"...33.543Z","msg":"listening on :18081"}
{"ts":"...35.195Z","msg":"SIGTERM received, failing readiness and draining"}
{"ts":"...36.976Z","msg":"stopped cleanly"}
work: done
```

The in-flight request still got `done`, the process exited only after it finished, and the password in `DATABASE_URL` never appeared in the log.

Spring Boot gives you most of this out of the box: since Spring Boot 3.4, graceful shutdown is **on by default** for embedded web servers (before that you set `server.shutdown=graceful`), and the wait per phase is `spring.lifecycle.timeout-per-shutdown-phase` (30s by default). The rest depends on how the container and Kubernetes are set up.

:::pitfall[A shell-form ENTRYPOINT means the JVM never receives SIGTERM]{level=mid}
With `ENTRYPOINT java -jar app.jar` (shell form), PID 1 in the container is `/bin/sh -c`, and the shell doesn't forward SIGTERM to the JVM. Kubernetes sends SIGTERM, nothing happens, and after `terminationGracePeriodSeconds` (30 seconds by default) it sends SIGKILL: in-flight requests are cut off, shutdown hooks never run, the last spans and logs are lost. Use the exec form, `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`, or end a wrapper script with `exec java ...`. To check: `docker stop` should stop the container within a few seconds, not after exactly 10 (Docker's default wait before SIGKILL).
:::

:::pitfall[A pod gets SIGTERM before it's removed from the load balancer, so new requests keep arriving]{level=senior}
When a pod is deleted, Kubernetes sends SIGTERM and removes the pod from Endpoints **in parallel**; kube-proxy, the ingress and the load balancer need a few seconds to catch up. If the app closes its listener as soon as SIGTERM arrives, requests still being routed to it get connection errors. The usual fix: a `preStop` hook that sleeps a few seconds (`sleep 5`, or `lifecycle.preStop.sleep` since Kubernetes 1.30) before SIGTERM reaches the app, readiness failing as soon as shutdown begins, and a `terminationGracePeriodSeconds` longer than preStop plus Spring's drain time.
:::

## X. Dev/prod parity: keep dev like production

12factor.net names three gaps between development and production: **time** (code written today reaches production weeks later), **personnel** (developers write, ops deploy) and **tools** (H2/SQLite in development, PostgreSQL in production). The aim is to close all three: deploy continuously, several times a day; have the people who write the code deploy and watch it; and use the same kind of backing services everywhere.

The tools gap causes the nastiest bugs: tests pass on H2, production fails on different syntax, locking behaviour or data types.

:::tradeoff[Test with in-memory H2, or with Testcontainers running the production database]{level=mid}
- **H2/HSQLDB**: starts in milliseconds, no Docker needed, fast tests. But PostgreSQL compatibility mode is only an approximation: no `jsonb`, no `SKIP LOCKED`, no partial indexes, different isolation behaviour; Flyway migrations written for PostgreSQL need separate versions. Green tests prove nothing about production.
- **Testcontainers** (real PostgreSQL, Kafka, Redis in Docker): the right version and the right behaviour; Spring Boot 3.1+ has `@ServiceConnection`, so the setup is close to zero. The cost: Docker in CI, and a few seconds per container start (share one container across the suite, or use reusable containers locally).
- I use Testcontainers for every test that touches a database or a broker, and Docker Compose (Spring Boot 3.1+ starts `compose.yaml` for you in development) so developer machines run the same versions as production.
:::

## XI. Logs: an event stream to stdout

The app doesn't manage log files: it doesn't write or rotate them. It writes each event to **stdout**, one per line, and the runtime (Docker, Kubernetes, agents such as Fluent Bit, Vector or the OTel Collector) collects them, adds metadata and ships them to log storage.

In Spring Boot: Logback already logs to the console by default; just **don't** set `logging.file.name` in a container. Prefer structured JSON logs (Spring Boot 3.4 has built-in `logging.structured.format.console=ecs` or `logstash`) with the trace id, so log storage can filter by field instead of by regex.

:::pitfall[Writing log files inside the container]{level=junior}
Logs written to `/var/log/app.log` inside a container live on the container's temporary filesystem: `kubectl logs` can't see them, they vanish when the container is removed, and a growing file can fill the node's disk and get pods evicted. Write to stdout/stderr and let the platform collect; if you really must write files (a legacy library), mount a volume and run a sidecar that reads them.
:::

The same idea (the app only emits events and doesn't decide where they go) now applies to metrics and traces as well, through OpenTelemetry; see [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

## XII. Admin processes: one-off tasks

Database migrations, data-fix scripts and REPL consoles run as **one-off processes** in the same environment as the regular processes: the same release (same image, same code) and the same config. Admin code lives in the same repo and ships with the app so versions never drift apart.

On Kubernetes: a Job (or an init container, or a Helm/Argo CD hook) running the same image with a different command. Don't SSH into a production pod to run SQL by hand: no review, no history, not repeatable.

:::tradeoff[Run migrations at application startup, or as a separate Job]{level=senior}
- **At startup** (Spring Boot's default when Flyway/Liquibase is on the classpath): simple, impossible to forget. Flyway takes a lock in the database, so several pods starting together won't migrate twice, but the others wait; a long migration (adding an index on a big table) makes the pod miss its startup probe and restart in a loop; and the app's DB account needs DDL rights.
- **A separate Job before rollout** (a Kubernetes Job, a Helm pre-upgrade hook, a pipeline step): the migration runs once with an account that has DDL rights, the app only needs DML, and a failed migration stops the rollout before any new pod starts. The cost: one more pipeline step, and you have to guarantee the Job → Deployment order.
- Either way, migrations must stay backward compatible with the running version (expand → migrate → contract), because during a rolling update old and new pods run against the new schema at the same time.
:::

## What twelve-factor leaves out, or needs a modern reading

- It was written in 2011 for a Heroku-style PaaS. Today Kubernetes takes care of much of factors V, VI, VIII, IX and XI at the platform level, but the app still has to be written for it (external config, no local state, proper SIGTERM handling).
- Read "environment variables" as "provided by the environment": ConfigMaps, Secrets mounted as files, secret managers. "Logs" has grown into telemetry: structured logs, metrics, traces.
- Missing: health checks, service-to-service security, API contracts, resilience when backing services are slow. "Beyond the Twelve-Factor App" (Kevin Hoffman, 2016) adds API first, telemetry, and authentication and authorization.
- In November 2024 Heroku open-sourced the twelve-factor manifesto so the community can update it; the most discussed topics are logging, telemetry and app identity.

## Exercises

### Exercise 1: Score an application

Task: a Spring Boot service has the traits below. Name the factor each one breaks and how to fix it. (a) An `application-prod.yml` in the repo holds the DB password. (b) CI builds a jar for staging, and after testing builds another jar for production. (c) Login sessions live in `HttpSession`, with sticky sessions on the load balancer. (d) Logs go to `/app/logs/app.log`. (e) A reconciliation job `@Scheduled(cron = "0 0 2 * * *")` lives in the same app, which runs 4 replicas. (f) Migrations are run by a developer SSHing into the server and running `psql -f`. (g) Tests use H2; production runs PostgreSQL 16. (h) The `Dockerfile` has `ENTRYPOINT java -jar app.jar`.

Solution:

| | Factor | Fix |
| --- | --- | --- |
| a | III Config | Remove it from the repo, rotate the password (it's in Git history), move it to a Secret/secret manager, add secret scanning to CI |
| b | V Build, release, run | Build the image once, tag it with the commit SHA, promote the same image from staging to production |
| c | VI Processes | Spring Session with Redis, or stateless tokens; turn off sticky sessions |
| d | XI Logs | Log JSON to stdout and let the platform collect it |
| e | VI/VIII | Move it to a CronJob or a 1-replica worker, or use ShedLock; make the job idempotent |
| f | XII Admin processes | Flyway in the repo, run as a Kubernetes Job from the same image before rollout |
| g | X Dev/prod parity | Testcontainers with PostgreSQL 16 |
| h | IX Disposability | `ENTRYPOINT ["java", "-jar", "/app/app.jar"]` so the JVM gets SIGTERM |

### Exercise 2: Graceful shutdown on Kubernetes

Task: the service handles requests that take up to about 10 seconds. Every deploy, clients see a few dozen 502s and "connection reset" errors. Write the Spring Boot and Kubernetes config for error-free deploys.

Solution:

```yaml
# application.yml
server:
  shutdown: graceful              # default since Spring Boot 3.4, explicit for older versions
spring:
  lifecycle:
    timeout-per-shutdown-phase: 20s
management:
  endpoint:
    health:
      probes:
        enabled: true             # /actuator/health/liveness and /readiness
```

```yaml
# deployment.yaml (excerpt)
spec:
  template:
    spec:
      terminationGracePeriodSeconds: 40     # > preStop (5) + drain (20) + margin
      containers:
        - name: booking
          image: registry.example.com/booking:a1b2c3
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8081 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /actuator/health/liveness, port: 8081 }
            periodSeconds: 10
          lifecycle:
            preStop:
              sleep: { seconds: 5 }          # Kubernetes 1.30+; older: exec ["sleep", "5"] (needs sleep in the image)
```

How it works: `preStop` gives the ingress and kube-proxy a few seconds to drop the pod before the app closes its listener; then Spring receives SIGTERM, readiness switches to `REFUSING_TRAFFIC`, the web server stops accepting new connections and waits up to 20 seconds for in-flight requests (twice the longest request); `terminationGracePeriodSeconds` covers both plus a margin for closing the connection pool and flushing logs and spans. Add an exec-form `ENTRYPOINT` and `maxUnavailable: 0` in the rolling-update strategy. I haven't run this Kubernetes config; the JVM side of graceful shutdown was tested in section IX.

## Interview questions

### Junior

:::interview[What is the Twelve-Factor App, and why does it still matter?]{level=junior}
Twelve principles for writing apps that run well on cloud platforms, distilled by Heroku in 2011. It still matters because Docker and Kubernetes assume apps follow most of them: config outside the image, stateless processes that scale horizontally, logs to stdout, graceful shutdown on SIGTERM. An app that breaks them will run on Kubernetes but be hard to scale and hard to deploy without errors.
:::

:::interview[Why shouldn't you write log files inside a container?]{level=junior}
The container's filesystem is temporary: logs disappear with the container, `kubectl logs` can't read files, and growing files fill the node's disk. The app should write events to stdout and let the platform collect and ship them; the app doesn't need to know where logs end up.
:::

### Mid

:::interview[What does twelve-factor config mean? Do Spring profiles break it?]{level=mid}
Config is whatever varies between deploys (URLs, credentials, host names) and must live outside the code, supplied by the environment; the test is whether you could open-source the repo right now without leaking secrets. Profiles holding per-environment values (`application-prod.yml` with URLs and passwords) do break it: secrets end up in Git, the image is tied to environments, and each new environment needs a new file. Profiles for behavioural differences are fine; values go through env, ConfigMaps and Secrets.
:::

:::interview[What does "stateless process" mean in a Spring Boot app?]{level=mid}
Nothing that has to outlive a request sits in the process's memory or disk: sessions go to Redis or into tokens, uploads go to object storage, data goes to the database. Then any request can go to any pod, scaling and restarts lose nothing, and you don't need sticky sessions. Local caches are allowed, as long as they're only caches and losing them doesn't corrupt anything.
:::

:::interview[How do build, release and run differ, and why separate them?]{level=mid}
Build turns code into an artifact (an image), a release is that artifact plus one environment's config with an immutable id, and run starts processes from a release. Separating them means the image is built once and promoted through environments (what runs in production is exactly what was tested), rollback is just rerunning the previous release, and nobody edits code on servers. That's why images are tagged with the commit SHA, never `latest`.
:::

:::interview[A slow Redis makes every request hang. What does the "backing services" factor suggest?]{level=mid}
A backing service is a resource attached through config that can be slow, down or replaced at any time, so the app must treat that as normal: short timeouts on every call, bounded retries, a circuit breaker, a fallback if Redis is only a cache. Health checks need the same distinction: Redis being down doesn't mean the process is dead, so keep it out of liveness, or Kubernetes will restart a fleet of healthy pods.
:::

### Senior

:::interview[How do you deploy a Spring Boot service on Kubernetes without dropping a single request?]{level=senior}
The app has to receive SIGTERM (exec-form `ENTRYPOINT`), shut down gracefully (default since Boot 3.4) with a timeout longer than the longest request, and fail readiness as soon as shutdown begins. Kubernetes needs a `preStop` sleep of a few seconds so load balancers drop the pod before the app closes its listener, a `terminationGracePeriodSeconds` longer than preStop plus drain time, and a rolling update with `maxUnavailable: 0` and a meaningful readiness probe so new pods only get traffic when they're ready. Workers don't commit offsets or ack until done, and jobs are idempotent so reruns are safe.
:::

:::interview[Where should database migrations run when you have many replicas and rolling updates?]{level=senior}
I prefer a separate Job from the same image before rollout, with an account that has DDL rights, so a failed migration blocks the rollout and the app only needs DML. Running at startup is simple and Flyway's lock prevents double runs, but a long migration makes pods miss their startup probe. More important than where they run: migrations must be backward compatible via expand/contract, because during a rolling update old and new pods run against the new schema together.
:::

:::interview[Which parts of twelve-factor do you think are outdated or missing?]{level=senior}
The spirit holds, but some parts need a broader reading: config isn't just environment variables but also Secrets mounted as files and secret managers with rotation; logs have grown into structured telemetry including metrics and traces. Missing pieces: health checks, service-to-service security, API contracts, resilience when backing services are slow. Kubernetes now handles process management, so the app's job is mostly to stay stateless, keep config external and handle its lifecycle properly.
:::

:::interview[Someone adds `@Scheduled` to a service running 6 replicas. What do you ask in review?]{level=senior}
The job will run 6 times; is that acceptable? If not, move it to a CronJob or a one-replica worker, or use a distributed lock like ShedLock. Is the job idempotent, since even with a lock an expired lease or a retry can make runs overlap? Does a long run block graceful shutdown, and if the pod is killed halfway, does the next run pick up correctly? Finally, are there metrics and alerts for when the job fails or doesn't run?
:::

## Useful phrases for interviews

- "We build the image once and promote the same artifact from staging to production."
- "Config that varies between deploys comes from the environment; secrets are mounted from a secret manager."
- "Our services are stateless, so any pod can serve any request and we don't need sticky sessions."
- "On SIGTERM the app fails its readiness check, drains in-flight requests, and then exits."
- "We scale out by adding processes, and each process type, web or worker, scales on its own."
- "Logs go to stdout as structured JSON, and the platform decides where they're shipped."
- "Migrations run as a one-off Job from the same image, and they're always backward compatible."
- "Testcontainers gives us dev/prod parity: the tests run against the same PostgreSQL version as production."

## References

- [The Twelve-Factor App](https://12factor.net/) (especially [III. Config](https://12factor.net/config), [VI. Processes](https://12factor.net/processes), [IX. Disposability](https://12factor.net/disposability), [XII. Admin processes](https://12factor.net/admin-processes))
- [Twelve-Factor App Methodology is now Open Source](https://12factor.net/blog/open-source-announcement)
- [Spring Boot: Graceful shutdown](https://docs.spring.io/spring-boot/3.4/reference/web/graceful-shutdown.html)
- [Kubernetes: Pod lifecycle, termination of pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination)

---

*Notes based on 12factor.net and practical experience, rewritten in my own words.*
