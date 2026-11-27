---
title: "The Twelve-Factor App: 12 principles for cloud-ready services, applied to Spring Boot and Kubernetes"
description: "The twelve factors from 12factor.net seen from 2026: which ones Kubernetes now handles for you and which are still your job (config and secrets, stateless processes, graceful SIGTERM shutdown, logs to stdout, migrations as admin processes), applied with Java 25, Spring Boot 4 and Docker; plus a JDK-only app tested with SIGTERM and how to review AI-written Dockerfiles and manifests."
date: 2026-11-18
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [twelve-factor, cloud-native, externalized-config, graceful-shutdown, stateless-service]
---

:::summary
```mermaid
flowchart LR
  A["One codebase"] --> B["Build image once"]
  B --> C["Release = image + config"]
  E["Config from environment"] --> C
  C --> D["Stateless processes"]
  F["Backing services via URL"] --> D
  D --> G["Scale out by process"]
  D --> H["Graceful SIGTERM shutdown"]
  D --> I["Logs to stdout"]
  C --> J["Admin: one-off process"]
```

- Config lives outside code and image; test: open-source the repo now without leaking a secret.
- Build the image **once**, tag it with the commit SHA, promote the same image everywhere.
- Stateless processes: sessions and files live in backing services; `@Scheduled` on 5 pods runs 5 times.
- Graceful on SIGTERM: exec-form `ENTRYPOINT`, a `preStop` sleep, a long enough grace period.
- Kubernetes handles ports, scaling, restarts; config, state, shutdown and logs are still your code's job.

**Read on if:** your service runs on several pods, every deploy brings a few 502s, or you're about to review AI-written Dockerfiles and manifests.
:::

::::sheet
### What the 12-Factor App is
Twelve principles written by **Heroku** engineers in 2011, still the foundation of Docker and Kubernetes: one image runs everywhere, scale by adding processes.

- Codebase, dependencies, **config**, backing services
- Build/release/run, **processes**, port binding, concurrency
- **Disposability**, dev/prod parity, logs
- Admin processes run once

### Config in the environment
**Config** is whatever differs between deploys: database URLs, passwords, hostnames. The test: could you open-source the repo right now without leaking secrets?

```yaml
spring:
  datasource:
    url: ${DATABASE_URL:<local default>}
    password: ${DATABASE_PASSWORD:}
# SPRING_DATASOURCE_URL overrides via relaxed binding
```

### Build once, promote everywhere
Build makes the image, a **release** = image + config with an immutable id, run starts processes from it. What runs in prod is exactly what was tested.

```mermaid
flowchart TD
  A["Commit"] --> B["Build the image once"]
  B --> C["Tag with commit SHA"]
  C --> D["Release = image + config"]
  D --> E["dev, staging, prod"]
  E -.->|rollback| F["Rerun the previous release"]
```

### Stateless processes
Anything that outlives a request lives in a **backing service**: the next request almost certainly hits another process.

| Violation | Fix |
| --- | --- |
| `HttpSession` + sticky sessions | JWT or Spring Session on Redis |
| Files in `/tmp/uploads` | Push to S3 |
| `@Scheduled` in a web app | CronJob, ShedLock, idempotent job |

### Graceful shutdown on Kubernetes
Processes can be stopped anytime, so start fast and **shut down gracefully on SIGTERM**: stop taking new work, finish in-flight requests.

- Exec-form `ENTRYPOINT` so the JVM gets SIGTERM
- `preStop` sleeps a few seconds until the LB drops the pod
- Readiness fails as soon as shutdown begins
- Grace period > preStop + drain time

### Remember
- Log JSON to stdout; never write log files in a container.
- Migrations run as one-off processes, same image, expand/contract.
- Dev/prod parity: Testcontainers instead of H2.
- Env vars are easy to leak; a secret manager is safer, one more dependency.
### Interview points
- Do Spring profiles violate it? → Yes, if they hold per-environment URLs and passwords.
- Deploy without dropping requests? → Exec entrypoint, preStop, readiness, graceful shutdown.
- `@Scheduled` on 6 replicas? → Runs 6 times: CronJob or lock, idempotent.
### Common mistakes
- `application-prod.yml` with production passwords committed to Git.
- Tagging images `latest`: nobody knows what prod runs, rollback is ambiguous.
- Shell-form `ENTRYPOINT java -jar`: SIGKILL after 30 seconds.
::::

## 1. The real problem

Team A scales from 2 to 20 pods in a minute and rolls back in 30 seconds. Team B rebuilds the jar for every environment, clients see a few dozen 502s on every deploy, and users get logged out whenever it scales. Both teams run the same Kubernetes; the difference is how the app is written.

## 2. Why an app that works on one machine breaks in the cloud

**Key idea:** in the cloud the platform starts, stops and clones processes at any moment. Anything the app keeps to itself (hard-coded config, sessions in RAM, local files, log files) gets lost or drifts.

Picture a standard shipping container: packed once, handled at any port (any environment), only the paperwork (config) changes.

```mermaid
sequenceDiagram
  participant K as Kubernetes
  participant P1 as Old pod
  participant P2 as New pod
  K->>P2: start same image, different config
  K->>P1: SIGTERM (deploy, scale, node reclaimed)
  Note over P1: session in RAM, file in /tmp, job running
  P1-->>K: exits, local state is gone
  K->>P2: the next request lands here
```

This isn't a Java problem: Go, Node.js or .NET services in containers hit exactly the same failures. 12factor.net groups the ways to avoid them into twelve factors:

| # | Factor | In one line |
| --- | --- | --- |
| I | Codebase | One repo, many deploys |
| II | Dependencies | Declare and isolate explicitly |
| III | Config | Store it in the environment |
| IV | Backing services | Attached resources |
| V | Build, release, run | Strictly separate build and run |
| VI | Processes | Stateless |
| VII | Port binding | Bind your own port |
| VIII | Concurrency | Scale out with processes |
| IX | Disposability | Fast startup and graceful shutdown |
| X | Dev/prod parity | Dev like production |
| XI | Logs | Event streams |
| XII | Admin processes | One-off processes |

::::deep[Where twelve-factor comes from, and the full lines]
The full lines: one codebase tracked in revision control, many deploys; explicitly declare and isolate dependencies; treat backing services as attached resources; execute the app as one or more stateless processes; export services via port binding; scale out via the process model; keep development, staging and production as similar as possible; treat logs as event streams; run admin tasks as one-off processes.

Written in 2011 by Adam Wiggins and other Heroku engineers, distilled from running hundreds of thousands of apps. A container image that runs unchanged in every environment is a twelve-factor app.
::::

## 3. Mental model

**Key idea:** in 2026, ask "does the platform already handle this factor, or does it still live in my code?". Kubernetes carries the operations side; how the process behaves is still up to you.

| Group | Factors | Who handles it |
| --- | --- | --- |
| Mostly done by the platform | II (image), VII (Service, Ingress), VIII (Deployment, HPA), half of V (registry, `kubectl rollout undo`, GitOps) | Containers and Kubernetes |
| Still your code's job | III config and secrets, VI stateless, IX graceful shutdown, XI logs to stdout | You |
| A process concern | I, X, XII | The team and the pipeline |

| Apply strictly | Use when | Don't use when (or relax it) |
| --- | --- | --- |
| All twelve factors | web services and workers running many replicas in containers | |
| VI stateless | APIs, consumers | databases, brokers: use a StatefulSet and volumes; they are someone else's backing service |
| III environment variables | plain config | secrets: mounted files or a secret manager are safer |
| XII admin processes | migrations, data-fix scripts | recurring work: that's a CronJob, a process type |

::::deep[What twelve-factor leaves out, the open-source move and the 2025 updates]
| Point | Modern reading |
| --- | --- |
| Heroku-style PaaS (2011) | Kubernetes takes care of much of V, VI, VIII, IX, XI |
| "Environment variables" | ConfigMaps, Secrets mounted as files, secret managers |
| "Logs" | Telemetry: logs, metrics, traces |
| Missing | Health checks, service-to-service security, API contracts, resilience |

- Written in 2011 for a Heroku-style PaaS. Kubernetes handles it at the platform level, but the app still has to be written for it: external config, no local state, proper SIGTERM handling. Read "environment variables" as "provided by the environment"; logs have become structured logs. Also missing: resilience when backing services are slow.
- "Beyond the Twelve-Factor App" (Kevin Hoffman, 2016) adds API first, telemetry, and authentication and authorization.
- In November 2024 Heroku open-sourced twelve-factor for the community to maintain; the most discussed topics are logging, telemetry and app identity. The same day, "Narrow Conduits and the Application-Platform Interface" proposed reading each factor as part of a narrow contract between app and platform.
- In February–March 2025 the `twelve-factor/twelve-factor` repo rewrote the pages for build/release/run, processes, port binding, backing services, disposability, dev/prod parity and admin processes, splitting each into concepts, examples and guidance. As of November 2026 there are still twelve factors, with no new factor or renumbered edition; the latest commit is from July 2025.
::::

## 4. In Spring Boot and Kubernetes

**Key idea:** most of it is configuration; the three usual mistakes are secrets in the repo, a shell-form `ENTRYPOINT` and pod shutdown timing.

```yaml
# application.yml (Spring Boot 4): local defaults, production overrides via env
spring:
  datasource:
    url: ${DATABASE_URL:jdbc:postgresql://localhost:5432/booking}
    password: ${DATABASE_PASSWORD:}
  config:
    import: optional:configtree:/run/secrets/   # secrets mounted as files
  lifecycle:
    timeout-per-shutdown-phase: 20s            # graceful shutdown is on by default since 3.4
logging:
  structured:
    format:
      console: ecs                             # JSON logs to stdout
---
# Dockerfile: exec form so the JVM receives SIGTERM
FROM eclipse-temurin:25-jre
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
---
# deployment.yaml (excerpt)
terminationGracePeriodSeconds: 40              # > preStop (5) + drain (20) + margin
lifecycle:
  preStop:
    sleep: { seconds: 5 }                      # Kubernetes 1.30+
```

Other stacks: Go reads `os.Getenv` and catches SIGTERM with `signal.NotifyContext`, then `server.Shutdown(ctx)`; Node.js uses `process.env` and `process.on("SIGTERM")`, then `server.close()`; .NET has `IHostApplicationLifetime.ApplicationStopping`.

::::deep[I. Codebase: one codebase, many deploys]
One app = one repo (or one clearly bounded directory in a monorepo); staging, production and developer machines are its **deploys**.

Several apps sharing code: extract a versioned library, don't copy it. Several repos always deployed together are a distributed monolith.

Deploys can be at different commits. A sign you're breaking it: several repos that form "one app" and always have to be deployed together.
::::

::::deep[II. Dependencies: declare and isolate]
Declare every dependency in `pom.xml`/`build.gradle` with a pinned version; never rely on whatever happens to be installed.

| What slips through | Fix |
| --- | --- |
| System tools used at runtime (`curl`, fonts, ImageMagick) | Put them in the image |
| Dynamic versions (`LATEST`, `+` in Gradle) | The wrapper and lock files |
| "Whatever JDK is on the server" | Name it in the image (`eclipse-temurin:25-jre`, the current LTS; previously `eclipse-temurin:21-jre`) |

Maven and Gradle make this almost the default, but the three things above still slip through; dynamic versions make today's build differ from yesterday's. A container image is the most thorough isolation there is.
::::

::::deep[III. Config: in the environment, profiles and secrets]
Whatever varies between deploys (database URLs, credentials, host names) comes from the environment. The litmus test: **could you open-source the repo right now without leaking any credentials?**

Spring Boot fits thanks to **relaxed binding**: `spring.datasource.url` can come from `SPRING_DATASOURCE_URL`, `app.payment.timeout` from `APP_PAYMENT_TIMEOUT`.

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
Passwords stay in Git history forever; per-deploy values go through env vars, ConfigMaps and Secrets.
:::

- Config also covers per-environment feature flags. Not config: internal wiring that's the same everywhere (which bean is injected where, which route maps to which controller).
- 12factor.net argues against two approaches: constants in code, and config grouped into named "environments" (`dev`, `test`, `prod`). Each new deploy (staging-2, a developer's machine, a client demo) needs yet another group, and the combinations soon become unmanageable; each setting should be independent and set per deploy.
- Spring Boot's precedence between config sources, `@ConfigurationProperties` and profiles: [Spring Boot from the inside](/en/posts/spring-boot-auto-configuration-va-vong-doi).
- The image is tied to environments. Passwords in Git: anyone who can read the repo has them, and deleting them leaves them in the commit history. Adding staging-2 means adding a file and rebuilding.
- Keep profiles for differences in **behaviour** (switching a group of beans on or off) if you really need them; passwords through a secret manager; add secret scanning (gitleaks, GitHub secret scanning) to CI.
- The rest of secret hygiene ([Encoding, hashing, encryption and signatures](/en/posts/ma-hoa-hash-va-chu-ky-so)): scan for secrets in CI; when one leaks, rotate first and clean Git history second; rotate without downtime by accepting the old and new key side by side; mask secrets in logs.

:::tradeoff[Environment variables vs a secret manager for sensitive values]{level=senior}
- **Environment variables** (the original twelve-factor answer): simple, readable from any language, hard to commit by accident. Downsides: they leak through `/proc/<pid>/environ`, `docker inspect`, `kubectl describe`, and `/actuator/env` if it's exposed; every child process inherits them; changing one needs a restart.
- **A secret manager** (Vault, AWS Secrets Manager, GCP Secret Manager), mounted as files through Kubernetes Secrets or a CSI driver: access control, auditing, automatic rotation, reloading without a restart. Downsides: one more startup dependency and more complex setup.
- What I do: plain config through env/ConfigMaps; secrets mounted as files (Spring Boot reads them with `spring.config.import=configtree:/run/secrets/`) or fetched from a secret manager. The spirit of factor III still holds: config is separate from code and image; "the environment" is just broader than environment variables now.
:::
::::

::::deep[IV. Backing services: attached resources, and what they promise when they fail]
Databases, Redis, Kafka and S3 are all located through URLs in config; moving to RDS is a change of `DATABASE_URL`. Backing services include SMTP and third-party APIs too; moving from self-hosted PostgreSQL to RDS changes no code.

The app must cope with backing services being slow or unreachable: timeouts, bounded retries, circuit breakers, and health checks that tell "I'm dead" apart from "the database is dead".

A circuit breaker temporarily stops calling a dependency that keeps failing. You also need to know what a backing service promises when it fails: Redis replication is asynchronous, so if the master replies "OK" and dies before the replica gets the command, that write is gone after failover. How much RDB or AOF, Sentinel or Cluster can lose: [Redis: persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster).
::::

::::deep[V. Build, release, run: three separate stages]
Build the image **once** and promote it through every environment: production runs exactly what was tested.

| Stage | What it does |
| --- | --- |
| **Build** | Commit to a jar, then an image (CI) |
| **Release** | Artifact + config, immutable id (v42) |
| **Run** | Start processes from a release |

Tag images by commit SHA (`booking:a1b2c3`), never `latest`; rollback = rerun the previous release.

- dev → staging → prod use the same image; nothing is rebuilt. Build runs in CI; any change creates a new release.
- With `latest` you can't tell what production runs and rollbacks are guesswork.
- Tag by commit SHA or version. Rollback reruns the old image + old config: `kubectl rollout undo`, or GitOps (Argo CD, Flux) keeping releases as commits in a config repo.
- A GitHub Actions pipeline for these three stages (builds the image once from `main`, promotes the same digest through staging to production, rolls back to the old digest): [CI/CD for a Spring Boot backend](/en/posts/ci-cd-pipeline-cho-backend).
::::

::::deep[VI. Processes: stateless, and scheduled jobs]
Anything that outlives a request lives in a backing service; the next request usually hits another process.

| Violation | Fix |
| --- | --- |
| `HttpSession` + sticky sessions | JWT or Spring Session with Redis |
| Uploads saved to `/tmp/uploads` | Push them to S3 |
| A local cache (Caffeine) as a data source | One copy per pod, drifting apart |

:::pitfall[`@Scheduled` runs on every replica once you scale out]{level=mid}
Scale from 1 to 5 pods and the report goes out 5 times, the refund is paid 5 times; split it out or lock it, and make the job idempotent.
:::

- Local memory and disk are only a short-lived cache within one request (processing an upload before pushing it to S3, say).
- The next request will almost certainly hit a different process. `HttpSession` lives in Tomcat's memory; uploads saved to `/tmp/uploads` get read back by a later request; `@Scheduled` in a web app is local state too.
- Sticky sessions: the load balancer always sends a user to the same server; 12factor.net calls that a violation outright.
- Jobs: split into their own process type (a 1-replica worker Deployment, or a Kubernetes CronJob), or use a distributed lock (ShedLock on a DB table). Idempotency (safe to rerun) matters most, because even with a lock an expired lease can let two copies overlap.
::::

::::deep[VII. Port binding and VIII. Concurrency: scale out with processes]
**Port binding:** the app is **self-contained** with an embedded web server (Tomcat/Jetty/Netty), not a WAR deployed into a shared Tomcat. Port from config `server.port=${PORT:8080}`; Actuator on its own `management.server.port=8081` so health checks and metrics aren't exposed to the Internet with the API. The app becomes another app's backing service through a URL.

**Concurrency:** divide work by **process type** (`web` handles HTTP, `worker` drains queues), each scaling independently. On Kubernetes each type is a Deployment from **the same image**, scaled with `replicas` or an HPA.

Twelve-factor doesn't forbid threads: the process is the unit you **scale out** with, and inside it you still use virtual threads or a pool.

Each Deployment differs only in its command. The app doesn't daemonise itself or write PID files; the platform manages processes.

:::tradeoff[Scale with threads inside one JVM, or with more processes]{level=mid}
- **Inside the process**: thread pools and virtual threads (since Java 21) use one machine well, share heap and caches, and have little overhead. But you're capped by one machine, one JVM crash takes everything down, and a GC pause hits every request in that process.
- **More processes** (twelve-factor): near-linear scaling across machines, good fault tolerance, each kind of work scaled on its own. The cost: each JVM takes a few hundred MB, startup takes time, local caches are duplicated.
- In practice: virtual threads or a sensible pool inside each process, and the number of processes (pods) driven by load. Split web and worker into separate Deployments so heavy background work doesn't compete for CPU with user requests.
:::
::::

::::deep[IX. Disposability: fast startup, graceful shutdown]
Processes are started or stopped at any moment (deploys, scaling, nodes being reclaimed).

| Requirement | How |
| --- | --- |
| **Start fast** (seconds) | Lazy init, trimmed auto-configuration, CDS/CRaC, the JDK 24+ AOT cache, native image |
| **Graceful on SIGTERM** | Stop taking new work, finish in-flight requests; workers NACK the job |
| **Survive sudden death** (`SIGKILL`) | **Reentrant** jobs: transactional or idempotent ([Idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)) |

Spring Boot 3.4+ turns graceful shutdown **on by default** (before that you set `server.shutdown=graceful`); Spring Boot 4 keeps it, and `server.shutdown=immediate` turns it off.

:::pitfall[A shell-form ENTRYPOINT means the JVM never receives SIGTERM]{level=mid}
PID 1 is `/bin/sh -c`, which doesn't forward SIGTERM; use the exec form `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`.
:::

:::pitfall[A pod gets SIGTERM before it's removed from the load balancer, so new requests keep arriving]{level=senior}
SIGTERM and removal from Endpoints happen **in parallel**; you need a `preStop` sleep and a long enough grace period.
:::

- The default covers embedded web servers; the wait per phase is `spring.lifecycle.timeout-per-shutdown-phase` (30s by default).
- Selective lazy initialisation, Class Data Sharing (CDS); native image only if you really need it. Since JDK 24 the AOT cache (JEP 483) speeds up startup with no code change. JDK 25 adds JEP 514 (one-step cache creation with `-XX:AOTCacheOutput`) and JEP 515 (method profiles in the cache for faster warmup).
- A worker returns its current job to the queue (NACK, don't commit the offset). Sudden death includes power loss; reentrant means rerunning from the start is still correct ([Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan)).
- SIGTERM is the "please stop" signal the platform sends first. How the container and Kubernetes combine graceful shutdown, `preStop` and readiness in a rolling update: [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
- With `ENTRYPOINT java -jar app.jar` (shell form), after `terminationGracePeriodSeconds` (30 seconds by default) Kubernetes sends SIGKILL: in-flight requests are cut off, shutdown hooks never run, the last spans and logs are lost. You can also end a wrapper script with `exec java ...`.
- To check: `docker stop` should stop the container within a few seconds, not after exactly 10 (Docker's default wait before SIGKILL).
- [Operating systems for backend engineers](/en/posts/he-dieu-hanh-kernel-process-thread): why PID 1 is special, how exit code 143 differs from 137, and when you need a real init such as `tini` (`docker run --init`) to forward signals and reap zombies.
- kube-proxy, the ingress and the load balancer need a few seconds to catch up; if the app closes its listener right away, requests still being routed to it get connection errors.
- `lifecycle.preStop.sleep` is beta and on by default since Kubernetes 1.30, GA since 1.34.
- A `preStop` hook that sleeps a few seconds (`sleep 5`, or `lifecycle.preStop.sleep`) before SIGTERM reaches the app; readiness fails as soon as shutdown begins; `terminationGracePeriodSeconds` longer than preStop plus Spring's drain time.
::::

::::deep[A JDK-only test app: config from the environment, SIGTERM and the test run]
The app reads config from the environment and refuses to start if something's missing, binds the port from `PORT`, and logs JSON to stdout. On SIGTERM it reports "not ready" and waits for in-flight requests before stopping. Run on JDK 21 and re-run on JDK 27 (November 2026) with the same result.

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

With bad config it stops immediately, with one error listing every problem:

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
::::

::::deep[X. Dev/prod parity: H2 or Testcontainers]
Close three gaps: **time**, **personnel**, **tools**.

| Gap | Close it with |
| --- | --- |
| Time | Deploy continuously, several times a day |
| Personnel | The people who write the code deploy and watch it |
| Tools | Testcontainers for every test that touches a database or a broker |

Examples of the three gaps: code written today reaches production weeks later; developers write, ops deploy; H2/SQLite in development, PostgreSQL in production.

The tools gap causes the nastiest bugs: tests pass on H2, production fails on different syntax, locking or data types. Testcontainers runs real PostgreSQL, Kafka, Redis in Docker during tests; use the same kind of backing services everywhere.

:::tradeoff[Test with in-memory H2, or with Testcontainers running the production database]{level=mid}
- **H2/HSQLDB**: starts in milliseconds, no Docker needed. But PostgreSQL compatibility mode is only an approximation: no `jsonb`, no `SKIP LOCKED`, no partial indexes, different isolation behaviour; Flyway migrations written for PostgreSQL need separate versions. Green tests prove nothing about production.
- **Testcontainers** (real PostgreSQL, Kafka, Redis in Docker): the right version and the right behaviour; Spring Boot 3.1+ has `@ServiceConnection`, so setup is close to zero (Spring Boot 4 ships with Testcontainers 2.0). The cost: Docker in CI, and a few seconds per container start (share one container across the suite, or use reusable containers locally).
- I use Testcontainers for every test that touches a database or a broker, and Docker Compose (Spring Boot 3.1+ starts `compose.yaml` for you in development) so developer machines run the same versions as production.
:::
::::

::::deep[XI. Logs: an event stream to stdout]
Don't write or rotate log files; write events to **stdout** and let the runtime collect them.

Don't set `logging.file.name`; use JSON logs (since Spring Boot 3.4, still in 4.x: `logging.structured.format.console=ecs`, `logstash` or `gelf`) with the trace id.

:::pitfall[Writing log files inside the container]{level=junior}
`/var/log/app.log` sits on a temporary filesystem: `kubectl logs` can't see it, it vanishes with the container, and filling the node's disk gets pods evicted.
:::

- Spring Boot's Logback logs to the console by default.
- The runtime (Docker, Kubernetes, agents such as Fluent Bit, Vector or the OTel Collector) collects events, adds metadata and ships them to log storage. Structured logs let you filter by field instead of by regex.
- The log agent, the store, which fields every line should carry: [centralized logging with ELK and structured logs](/en/posts/logging-tap-trung-elk-va-structured-log).
- If you must write files (a legacy library), mount a volume and run a sidecar that reads them; otherwise write to stdout/stderr.
- The same idea (the app only emits events and doesn't decide where they go) now applies to metrics and traces through OpenTelemetry: [Distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).
::::

::::deep[XII. Admin processes: migrations at startup or as a separate Job]
Migrations, data-fix scripts and REPLs run as **one-off processes** from the same image and config. On Kubernetes: a Job running the same image with a different command. Don't SSH into a production pod to run SQL by hand.

Admin processes use the same release (same code) and config as regular processes; REPL consoles too. The Job can be an init container or a Helm/Argo CD hook instead. Running SQL by hand over SSH means no review, no history, not repeatable.

Admin code lives in the same repo and ships with the app so versions never drift. Running migrations at startup is simple; a separate Job before rollout is safer. Running Flyway as its own pipeline step before the rollout: [CI/CD for a Spring Boot backend](/en/posts/ci-cd-pipeline-cho-backend).

:::tradeoff[Run migrations at application startup, or as a separate Job]{level=senior}
- **At startup** (Spring Boot's default when Flyway/Liquibase is on the classpath): simple, impossible to forget. Flyway takes a lock in the database so several pods won't migrate twice, but the others wait. A long migration (an index on a big table) makes the pod miss its startup probe and restart in a loop. The app's DB account needs DDL rights.
- **A separate Job before rollout** (a Kubernetes Job, a Helm pre-upgrade hook, a pipeline step): runs once with an account that has DDL rights, and the app only needs DML. A failed migration stops the rollout before any new pod starts. The cost: one more step, and you must guarantee the Job → Deployment order.
- Either way, migrations must stay backward compatible (expand → migrate → contract), because during a rolling update old and new pods run against the new schema at the same time.
:::
::::

## 5. Working with AI

**Key idea:** AI writes Dockerfiles, Helm charts and `application.yml` fast, and they usually work straight away on a dev machine; the bugs only show when you scale, deploy, or a pod gets stopped.

**Hand to AI:** multi-stage Dockerfiles, Deployment and migration Job manifests, moving `application-*.yml` values to environment variables, Testcontainers tests.

**Check in AI-written code:**

- [ ] `grep -rniE 'password|secret|token' src/main/resources` finds no real values; no `application-prod.yml` with passwords.
- [ ] `ENTRYPOINT` is exec form (`["java", ...]`), or a script that ends with `exec java`.
- [ ] The image tag is a commit SHA or digest, not `latest`; CI doesn't rebuild per environment.
- [ ] `terminationGracePeriodSeconds` > `preStop` + `timeout-per-shutdown-phase`; readiness and liveness use separate endpoints.
- [ ] No `logging.file.name`, no files written to `/tmp` for a later request to read.
- [ ] Every `@Scheduled` has a CronJob, a 1-replica worker or ShedLock, and the job is idempotent.
- [ ] `docker stop` finishes within a few seconds, not after exactly 10.

**Sample prompt:**

```text
Here are the Dockerfile, deployment.yaml and application.yml of a Spring Boot 4 service
running 6 replicas on Kubernetes; the longest request takes about 10 seconds.
1. Score each twelve-factor factor: pass / violation / not applicable, citing the file line as evidence.
2. Work out the pod shutdown time budget: preStop, drain, grace period. Will it get SIGKILL?
3. List every piece of local state (sessions, files, @Scheduled, caches used as a data source).
4. Propose fixes as a diff; don't apply them until I agree.
Don't guess: ask where information is missing.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement on real config: review what AI wrote, read a deploy incident, choose among AI suggestions.

### Exercise 1: Review an AI-written Dockerfile and manifest

AI generated the config below, described as "zero-downtime, graceful shutdown enabled". Find the two bugs that still cut requests off during a deploy.

```yaml
# Dockerfile
FROM eclipse-temurin:25-jre
COPY app.jar /app/app.jar
ENTRYPOINT java -jar /app/app.jar
# deployment.yaml (excerpt)
terminationGracePeriodSeconds: 20
lifecycle:
  preStop:
    sleep: { seconds: 10 }
# application.yml
spring.lifecycle.timeout-per-shutdown-phase: 20s
```

::::deep[Solution to exercise 1]
- Shell-form `ENTRYPOINT`: PID 1 is `/bin/sh -c`, the JVM never gets SIGTERM and graceful shutdown never runs; when the grace period ends it's SIGKILL (exit 137). Fix: `ENTRYPOINT ["java", "-jar", "/app/app.jar"]`.
- Time budget: preStop 10 seconds + up to 20 seconds of drain = 30 seconds, more than the 20-second grace period. The grace period counts from the start of preStop, so Spring has only about 10 seconds before SIGKILL. Fix: `terminationGracePeriodSeconds: 40`, or a shorter drain.
- How to prove it: `docker stop` takes exactly 10 seconds and exits 137 instead of 143; on the cluster, run constant load during `kubectl rollout restart` and count 5xx responses.
::::

### Exercise 2: Read a 502-on-deploy incident

The service handles requests that take up to about 10 seconds. Every deploy, clients see a few dozen 502s and "connection reset" errors. The app already uses an exec-form `ENTRYPOINT`. Diagnose it, and write the Spring Boot and Kubernetes config for error-free deploys.

::::deep[Solution to exercise 2]
With the exec entrypoint in place, the usual root cause is a missing `preStop`: SIGTERM and removal from Endpoints run in parallel, so the app closes its listener before the ingress stops sending.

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
              sleep: { seconds: 5 }          # Kubernetes 1.30+ (GA 1.34); older: exec ["sleep", "5"] (needs sleep in the image)
```

The shutdown sequence:

1. `preStop` gives the ingress and kube-proxy a few seconds to drop the pod before the app closes its listener.
2. Spring receives SIGTERM, readiness switches to `REFUSING_TRAFFIC`, the web server stops accepting new connections and waits up to 20 seconds for in-flight requests (twice the longest request).
3. `terminationGracePeriodSeconds` covers both, plus a margin for closing the connection pool and flushing logs and spans.

Add an exec-form `ENTRYPOINT` and `maxUnavailable: 0` in the rolling-update strategy. I haven't run this Kubernetes config; the JVM side of graceful shutdown was tested with the JDK-only app in section 4.
::::

### Exercise 3: Choose among AI suggestions

AI audited a Spring Boot service running 4 replicas and proposed fixes. Which proposals are wrong or incomplete?

| | Current state | AI proposes |
| --- | --- | --- |
| a | An `application-prod.yml` in the repo holds the DB password | Delete the file from the repo, move it to a Secret |
| b | CI builds a jar for staging, and after testing builds another jar for production | Build the image once, promote the same digest |
| c | Login sessions live in `HttpSession`, with sticky sessions on the load balancer | Keep sticky sessions, raise the timeout |
| d | Logs go to `/app/logs/app.log` | JSON logs to stdout |
| e | A reconciliation job `@Scheduled(cron = "0 0 2 * * *")` lives in the same app | Add `synchronized` to the job method |
| f | Migrations: a developer SSHes into the server and runs `psql -f` | Flyway, run as a Job before rollout |
| g | Tests use H2; production runs PostgreSQL 16 | Testcontainers with PostgreSQL 16 |
| h | The `Dockerfile` has `ENTRYPOINT java -jar app.jar` | Exec form |

::::deep[Solution to exercise 3]
Wrong: (c) and (e); incomplete: (a).

| | Factor | Fix |
| --- | --- | --- |
| a | III Config | Remove it from the repo, rotate the password (it's in Git history), move it to a Secret/secret manager, add secret scanning to CI |
| b | V Build, release, run | Build the image once, tag it with the commit SHA, promote the same image from staging to production |
| c | VI Processes | Spring Session with Redis, or stateless tokens; turn off sticky sessions |
| d | XI Logs | Log JSON to stdout and let the platform collect it |
| e | VI/VIII | Move it to a CronJob or a 1-replica worker, or use ShedLock; make the job idempotent. `synchronized` only locks within one JVM, so 4 replicas still run it 4 times |
| f | XII Admin processes | Flyway in the repo, run as a Kubernetes Job from the same image before rollout |
| g | X Dev/prod parity | Testcontainers with PostgreSQL 16 |
| h | IX Disposability | `ENTRYPOINT ["java", "-jar", "/app/app.jar"]` so the JVM gets SIGTERM |
::::

::::deep[References]
- [The Twelve-Factor App](https://12factor.net/) (especially [III. Config](https://12factor.net/config), [VI. Processes](https://12factor.net/processes), [IX. Disposability](https://12factor.net/disposability), [XII. Admin processes](https://12factor.net/admin-processes))
- [Twelve-Factor App Methodology is now Open Source](https://12factor.net/blog/open-source-announcement) and the [12factor.net blog](https://12factor.net/blog) (posts from February and April 2025); the [twelve-factor/twelve-factor](https://github.com/twelve-factor/twelve-factor) repo
- [Spring Boot: Graceful shutdown](https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html) (older: [3.4](https://docs.spring.io/spring-boot/3.4/reference/web/graceful-shutdown.html))
- [Spring Boot 4.0.0 available now](https://spring.io/blog/2025/11/20/spring-boot-4-0-0-available-now/), [Spring Boot 4.0 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes) (Testcontainers 2.0), [System Requirements](https://docs.spring.io/spring-boot/4.0/system-requirements.html) (Java 17+, works with Java 25)
- [Kubernetes: Pod lifecycle, termination of pods](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination), [KEP-3960: Pod lifecycle sleep action](https://www.kubernetes.dev/resources/keps/3960/) (alpha 1.29, beta 1.30, GA 1.34)
- [JEP 483](https://openjdk.org/jeps/483), [JEP 514](https://openjdk.org/jeps/514), [JEP 515](https://openjdk.org/jeps/515) (AOT cache, JDK 24–25)
::::

## Remember

- [ ] The "open-source the repo" test; why an `application-prod.yml` with passwords breaks it.
- [ ] Build the image once, tag the commit SHA; rollback is rerunning the previous release.
- [ ] Three "stateful process" violations, including `@Scheduled` on many replicas, and the fixes.
- [ ] Shut down pods without dropping requests: exec `ENTRYPOINT`, `preStop`, readiness, graceful shutdown, grace period.
- [ ] Migrations at startup vs as a Job; why they must be expand/contract.
- [ ] Log JSON to stdout; Testcontainers instead of H2.
- [ ] Say which factors Kubernetes already handles and which still live in your code.
- [ ] Review AI-written Dockerfiles and manifests with the checklist in section 5, and work out the pod shutdown time budget.

## Useful phrases for interviews

- "We build the image once and promote the same artifact from staging to production."
- "Config that varies between deploys comes from the environment; secrets are mounted from a secret manager."
- "Our services are stateless, so any pod can serve any request and we don't need sticky sessions."
- "On SIGTERM the app fails its readiness check, drains in-flight requests, and then exits."
- "We scale out by adding processes, and each process type, web or worker, scales on its own."
- "Logs go to stdout as structured JSON, and the platform decides where they're shipped."
- "Migrations run as a one-off Job from the same image, and they're always backward compatible."
- "Testcontainers gives us dev/prod parity: the tests run against the same PostgreSQL version as production."
