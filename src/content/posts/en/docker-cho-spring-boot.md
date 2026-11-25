---
title: "Docker for Spring Boot: images, multi-stage Dockerfiles, the JVM in a container and Compose"
description: "What a container is (namespaces, cgroups), layers and the build cache, a multi-stage Dockerfile with layered jars, choosing a base image, JVM memory, non-root users, PID 1 and graceful shutdown, healthchecks, Docker Compose for local development and image vulnerability scanning."
date: 2026-11-18
area: devops-tooling
level: mid
kind: practice
series: backend-advanced
tags: [docker, container, dockerfile, spring-boot, docker-compose, jvm]
---

Interviews love the places where Java containers break: a 1 GB image that takes 8 minutes to build, pods that get `OOMKilled`, requests cut off on every deploy. This post goes from what a container is to a production Dockerfile for Spring Boot and a `compose.yaml` for local development. The kernel side is in the posts on the [operating system](/en/posts/he-dieu-hanh-kernel-process-thread) and on [virtual memory and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm).

:::summary
- A container is an **ordinary Linux process**: namespaces limit what it sees, cgroups what it uses; it shares the host kernel.
- An image is a stack of read-only layers; put what rarely changes (JRE, dependencies) first, code last.
- Build in a separate stage and split the jar with `extract --layers`: a code change ships a few KB, not a 22 MB fat jar.
- Default base image: a JRE on Debian/Ubuntu; distroless has no shell; Alpine uses musl.
- JVM: set `-XX:MaxRAMPercentage` (often 75) instead of a hard `-Xmx`; `OOMKilled` (137) is the kernel.
- Trap #1: a shell-form `ENTRYPOINT` keeps SIGTERM from reaching Java, so deploys cut requests.

**Picture it:** a container is a hotel room: same building (kernel), but its own lock, its own electricity meter, and it only sees its own things.
:::

::::sheet
### What a container is
A container is an **ordinary Linux process** sharing the host kernel. The kernel limits what it sees with **namespaces** and what it uses with **cgroups**, so it starts in milliseconds.

| Mechanism | What it does | Example |
| --- | --- | --- |
| Namespace | Isolates what a process sees | Own `pid`, `net`, `mnt` |
| Cgroup | Limits and counts resources | `memory.max`, `cpu.max` |
| Virtual machine | Own kernel, stronger isolation | More RAM, slow start |

### Layers and instruction order
Every `RUN` and `COPY` creates a read-only **layer**. Change one and every later layer rebuilds, so what **rarely changes** goes first.

- `COPY pom.xml`, then `dependency:go-offline` first
- `COPY src` last: code edits don't refetch dependencies
- `--mount=type=cache,target=/root/.m2` keeps the Maven cache
- `.dockerignore` drops `target/` and `.git`

### A multi-stage Dockerfile
The build stage has the JDK and Maven; the run stage has only the **JRE** and the jar split by `extract --layers`. A code edit pushes a 4 KB `application` layer, not 21 MB of dependencies.

```dockerfile
FROM eclipse-temurin:21-jdk AS build
# ... mvnw package + extract --layers
FROM eclipse-temurin:21-jre
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["java", "-jar", "app.jar"]
```

### Picking a base image
The base image sets the size, how many vulnerabilities you patch, and how you debug. The safe default is a **JRE on Debian/Ubuntu**.

| Base image | Size | Watch out |
| --- | --- | --- |
| `21-jre` | 116 MB | glibc, the safe default |
| `21-jre-alpine` | 74 MB | musl: native library, DNS issues |
| distroless | Close to Alpine | glibc, no shell |

### JVM memory in a container
The JVM reads the cgroup limit and uses 25% for heap by default. Set **`MaxRAMPercentage=75`** to leave room for metaspace, thread stacks and direct buffers.

- Pass flags via `JAVA_TOOL_OPTIONS`, no shell needed
- `-XX:+ExitOnOutOfMemoryError` to die cleanly and restart
- `OOMKilled` (137): the kernel killed it, RSS beat the limit
- `-Xmx` equal to the limit: the pod restarts in cycles

### Shutting down cleanly on deploy
Docker and Kubernetes send **SIGTERM** to PID 1, wait, then SIGKILL. Use the **exec** form of `ENTRYPOINT` so Java is PID 1, and enable `server.shutdown=graceful`.

```mermaid
flowchart TD
  A["docker stop / rollout"] --> B["SIGTERM to PID 1"]
  B -->|"shell form"| C["sh swallows the signal"]
  C --> D["SIGKILL: requests cut"]
  B -->|"exec form"| E["Java gets SIGTERM"]
  E --> F["Finish requests, refuse new ones"]
```

### Remember
- Containers share the host kernel: namespaces isolate, cgroups limit.
- Rarely changing things first, code last.
- Production: JRE, non-root, exec-form `ENTRYPOINT`.
- Deploy immutable tags or digests, never `latest`.
### Interview points
- Container vs VM? → Shares the host kernel, isolated by namespaces and cgroups.
- Why is the image build slow? → Code copied before dependencies, cache breaks every time.
- `OOMKilled` vs `OutOfMemoryError`? → Kernel kill on RSS, not the JVM's full heap.
### Common mistakes
- Shell-form `ENTRYPOINT`: Java misses SIGTERM, deploys cut requests.
- A `HEALTHCHECK` calling `curl` in an image without `curl`.
- Calling `localhost` instead of the service name in Docker Compose.
::::

## 1. What a container is: an isolated process, not a virtual machine

**Key idea:** the kernel gives a process a private world through **namespaces** and limits CPU and RAM through **cgroups**; there is no second kernel.

| Namespace | What the container gets its own copy of |
| --- | --- |
| `pid` | process tree; the app is PID 1 |
| `net` | network interfaces, IP, ports, routes |
| `mnt` | directory tree (the image's file system) |
| `user` | UIDs (root inside can be an unprivileged user outside) |

A cgroup limits and accounts resources for the whole group: `memory.max`, `cpu.max`, `pids.max`.

```mermaid
flowchart LR
  subgraph VM["Virtual machines"]
    H1[Hypervisor] --> G1[Guest kernel A] --> A1[JVM A]
    H1 --> G2[Guest kernel B] --> B1[JVM B]
  end
  subgraph CT["Containers"]
    K[One host Linux kernel] --> C1["JVM A (namespaces + cgroup)"]
    K --> C2["JVM B (namespaces + cgroup)"]
  end
```

:::tradeoff[Container or virtual machine]{level=mid}
| | Container | Virtual machine |
| --- | --- | --- |
| Gain | Light, fast start, many per host | Own kernel, strong security boundary |
| Cost | Weaker isolation: `--privileged`, mounting `docker.sock` can lead to escaping to the host | RAM, slow startup |

In practice you use both: Kubernetes runs containers on VMs; for strong isolation use gVisor or Kata Containers.
:::

::::deep[Other namespaces, cgroups and Docker Desktop]
- Other namespaces: `uts` (own hostname), `ipc` (shared memory, semaphores), `cgroup` (sees only its own cgroup).
- How CPU quota causes throttling is in the [operating system post](/en/posts/he-dieu-hanh-kernel-process-thread); how exceeding `memory.max` triggers the OOM killer is in the [virtual memory post](/en/posts/bo-nho-ao-page-cache-va-jvm).

:::til[Docker on macOS and Windows runs inside a Linux VM]{level=junior}
Namespaces and cgroups are Linux kernel features, so Docker Desktop starts a small Linux VM. Consequences: bind mounts from a Mac are slower, and an image built on an ARM Mac is `arm64` and won't run on an `amd64` server unless you build multi-platform (`docker buildx build --platform linux/amd64,linux/arm64`).
:::
::::

## 2. Images and layers: why instruction order decides build speed

**Key idea:** once a layer changes, every layer after it rebuilds, so what rarely changes goes first.

| Concept | What it is |
| --- | --- |
| Image | Read-only layers + config (`ENTRYPOINT`, `ENV`, `USER`) |
| Container | Image + one writable layer (overlayfs); removed with the container, so keep data in a volume |
| Cache key | `COPY`: file content; `RUN`: the command string |
| `.dockerignore` | Keeps `target/` and `.git` out of the build context |

:::pitfall[Copying all the source before downloading dependencies]{level=mid}
```dockerfile
COPY . .
RUN ./mvnw package
```
Change one Java line and Maven downloads every dependency again. Split it: `COPY pom.xml` and `.mvn/`, `RUN ./mvnw dependency:go-offline`, and only then `COPY src`.
:::

::::deep[Layer caching in detail]
- Each `RUN`, `COPY` and `ADD` creates a layer on top of the `FROM` image; Docker reuses a layer when the instruction and its input files haven't changed.
- Layers are shared between images and only missing ones are pulled.
- Because the `RUN` cache key is the command string, `RUN apt-get update` won't rerun when new packages appear.
- `.dockerignore` gives faster builds and no leaked sensitive files.
- With BuildKit, `RUN --mount=type=cache,target=/root/.m2` keeps the Maven repository across builds without putting it in the image.
::::

## 3. A multi-stage Dockerfile for Spring Boot

**Key idea:** the first stage has the JDK and Maven to build; the last has only a JRE and the layered jar.

```dockerfile
# syntax=docker/dockerfile:1
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp package -DskipTests \
 && java -Djarmode=tools -jar target/*.jar extract --layers --destination /extracted

FROM eclipse-temurin:21-jre
RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "orders-0.0.1-SNAPSHOT.jar"]
```

`extract --layers` (Spring Boot 3.3+) splits the jar into `dependencies`, `spring-boot-loader`, `snapshot-dependencies`, `application`. Measured on Spring Boot 4.0.9: `dependencies` 21 MB, `application` 4 KB.

:::tradeoff[Hand-written Dockerfile, buildpacks or Jib]{level=senior}
| Option | Gain | Cost |
| --- | --- | --- |
| Hand-written Dockerfile | Full control, readable | Team maintains best practices and patches the base image |
| Buildpacks (`./mvnw spring-boot:build-image`, Paketo) | Layering, non-root, a memory calculator that derives `-Xmx` | Needs a Docker daemon, harder to customise |
| Jib (Google's Maven plugin) | No Docker daemon, great for CI | No arbitrary `RUN` |
:::

::::deep[The build stage in CI]
In CI the `build` stage is usually replaced by the existing Maven step, and the Dockerfile just copies the tested jar ([CI/CD post](/en/posts/ci-cd-pipeline-cho-backend)). Set `<finalName>app</finalName>` in the POM for a tidy jar name. The runtime image carries no compiler, source or `.m2` repository. Need control: Dockerfile; want the least to maintain: buildpacks or Jib.
::::

## 4. Choosing a base image: JRE, distroless or Alpine

**Key idea:** default to a JRE on Debian/Ubuntu; distroless for a small attack surface; Alpine only once verified on musl.

| Base image | Compressed size (amd64, Docker Hub) | Shell | Notes |
| --- | --- | --- | --- |
| `eclipse-temurin:21-jdk` | 225 MB | yes | build only, don't run it in production |
| `eclipse-temurin:21-jre` | 116 MB | yes | glibc, safe default |
| `eclipse-temurin:21-jre-alpine` | 74 MB | yes (`ash`) | musl libc |
| `gcr.io/distroless/java21-debian12` | small, estimated close to Alpine | **no** | glibc, `:nonroot` tag runs as UID 65532 |

:::pitfall[Alpine uses musl, not glibc]{level=senior}
Libraries with native parts (snappy-java, zstd-jni, RocksDB, Netty tcnative) may ship `.so` files for glibc only: `UnsatisfiedLinkError`. musl's DNS resolver also differs, causing odd resolution failures in Kubernetes. For small images pick distroless (still glibc).
:::

::::deep[musl and distroless details]
- Sizes are from Docker Hub on 18 Nov 2026; distroless isn't on Docker Hub, so it's an estimate.
- The JDK has musl builds, so pure Java runs; the native issue hits only some versions of those libraries.
- musl DNS: different handling of `search`/`ndots`; older musl versions don't retry over TCP for large DNS answers.
- musl's memory allocator can be slower under heavily threaded load. The few dozen MB saved are rarely worth it.

:::til[Distroless has no shell, so everything must be exec form]{level=mid}
Distroless holds only the JRE, CA certificates and a few system files: no `sh`, no `curl`, no package manager. `ENTRYPOINT ["sh", "-c", ...]` and `HEALTHCHECK CMD curl ...` can't run. The `java21` image already sets `ENTRYPOINT ["/usr/bin/java", "-jar"]`, so you only add `CMD ["app.jar"]`. Debug with the `:debug` tag (it has busybox) or `kubectl debug`, which attaches a temporary container to the pod.
:::
::::

## 5. The JVM in a container: getting memory right

**Key idea:** the JVM takes 25% of the cgroup limit as heap by default; set `-XX:MaxRAMPercentage=75` for a typical web service, then measure.

| Flag / symptom | Meaning |
| --- | --- |
| `JAVA_TOOL_OPTIONS` | Read by the JVM itself; no shell to expand `$JAVA_OPTS`, exec form kept |
| `-XX:+ExitOnOutOfMemoryError` | Die cleanly on a full heap and get restarted |
| `OutOfMemoryError` | Thrown by the JVM, leaves a stack trace |
| `OOMKilled`, exit code 137 | Kernel kill because RSS exceeded `memory.max`; the log says nothing |

:::pitfall[Setting -Xmx equal to the memory limit]{level=mid}
`-Xmx1g` with `memory: 1Gi`: the JVM needs a few hundred MB outside the heap, RSS crosses the limit, and the kernel kills it (137) before any `OutOfMemoryError`. Use `MaxRAMPercentage`, or keep `-Xmx` below the limit by a margin measured with NMT.
:::

::::deep[Off-heap memory]
The remaining 25% covers metaspace, thread stacks and direct buffers; the exact number must be measured. The non-heap areas, the NMT experiment and how to pick the percentage are in the [virtual memory, page cache and JVM post](/en/posts/bo-nho-ao-page-cache-va-jvm). Symptom of `-Xmx` at the limit: the pod restarts periodically and the log just stops.
::::

## 6. Running safely and stopping cleanly: non-root, PID 1, healthchecks

**Key idea:** run as a normal user, make Java PID 1 with exec form, and enable `server.shutdown=graceful`.

| Concern | How |
| --- | --- |
| Non-root | `USER app` as in the Dockerfile in section 3 |
| PID 1 | Shell form `ENTRYPOINT java -jar app.jar` makes `sh` PID 1 and it swallows SIGTERM |
| Graceful shutdown | SIGTERM during a 5-second request: it still returns 200, new requests are refused |
| Healthcheck | `HEALTHCHECK` for Compose; Kubernetes **ignores** it and uses probes |

:::pitfall[A HEALTHCHECK that calls curl in an image without curl]{level=junior}
`HEALTHCHECK CMD curl -f http://localhost:8080/actuator/health` fails silently without `curl` (distroless certainly lacks it): the container is `unhealthy` while the app works. Check with `docker inspect --format '{{json .State.Health}}'`.
:::

::::deep[Grace periods and probes]
- `docker stop` and Kubernetes send SIGTERM, wait (Docker 10 seconds by default, Kubernetes 30), then SIGKILL. The signal mechanism is in the [operating system post](/en/posts/he-dieu-hanh-kernel-process-thread). The graceful shutdown run is exercise 2.
- `HEALTHCHECK` runs every 30 seconds by default, 3 failures means `unhealthy`; Compose uses it via `condition: service_healthy`.
- Kubernetes calls probes on `/actuator/health/liveness` and `/actuator/health/readiness`; probe configuration and rollout are in [the post on deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary). Without tools in the image, leave it to Kubernetes probes.
::::

## 7. Docker Compose for local development

**Key idea:** one `compose.yaml` starts PostgreSQL and Redis at production versions, waits until they're ready, then starts the app.

```yaml
services:
  postgres:
    image: postgres:17
    environment:
      POSTGRES_DB: orders
      POSTGRES_USER: orders
      POSTGRES_PASSWORD: dev-only
    ports: ["5432:5432"]
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U orders -d orders"]
      interval: 5s
      retries: 10
  redis:
    image: redis:7.4
    ports: ["6379:6379"]
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      retries: 10
  app:
    build: .
    profiles: [full]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://postgres:5432/orders
      SPRING_DATASOURCE_USERNAME: orders
      SPRING_DATASOURCE_PASSWORD: dev-only
      SPRING_DATA_REDIS_HOST: redis
    ports: ["8080:8080"]
    depends_on:
      postgres: { condition: service_healthy }
      redis: { condition: service_healthy }
volumes:
  pgdata:
```

- Services reach each other by **service name** (`postgres`), not `localhost`.
- `depends_on` without `condition` only waits for the container to **start**, not for PostgreSQL to accept connections.

::::deep[Profiles and secrets]
- The whole team gets the same environment with one `docker compose up`.
- `profiles: [full]`: by default only infrastructure starts and developers run the app from the IDE. With the `spring-boot-docker-compose` dependency (Spring Boot 3.1+), the app runs `docker compose up` itself and wires the datasource.
- These passwords are for laptops only; production reads secrets from the environment ([12-factor](/en/posts/twelve-factor-app)).
::::

## 8. Image size, tags and vulnerability scanning

**Key idea:** use immutable tags, never deploy `latest`, and scan in CI.

| Concern | How |
| --- | --- |
| Smaller | Multi-stage, JRE instead of JDK, `apt-get install` and cache cleanup in the same `RUN` |
| Tags | `orders:1.4.2`, `orders:sha-a1b2c3`; safest is the digest `orders@sha256:...` |
| Scanning | Trivy, Grype, Docker Scout; CI blocks fixable `CRITICAL`/`HIGH` |
| Rebuild regularly | Pick up JRE and OS patches even without code changes |

::::deep[Why these rules]
- Small images pull fast and have fewer packages to patch. Deleting files in a later layer doesn't shrink the image.
- `latest` is just the default tag name, not "newest", and can be overwritten; a digest is tied to content.
- Scanners compare the image's packages against CVE databases. Export an SBOM (bill of materials) to find quickly which images a new CVE hits.
::::

## Exercises

### Exercise 1: Review a Dockerfile

**Task.** The Dockerfile below takes 6 minutes to build after a one-line change, the image is over 600 MB, and every deploy fails a few requests. Find at least six problems and rewrite it.

```dockerfile
FROM maven:3-eclipse-temurin-21
COPY . /app
WORKDIR /app
RUN mvn package
ENV JAVA_OPTS="-Xmx1g"
EXPOSE 8080
CMD java $JAVA_OPTS -jar target/orders-0.0.1-SNAPSHOT.jar
```

::::deep[Solution to Exercise 1: eight problems and the fixed Dockerfile]
1. **Single stage**: the runtime image carries the JDK, Maven, source and `.m2`.
2. **`COPY .` before building**: one changed line re-downloads every dependency; no `.dockerignore`.
3. **Floating `maven:3-...` tag**: next month builds a different image. Pin the version (and digest).
4. **`mvn package` runs the tests** during the image build: slow, and Testcontainers fails without Docker. Tests belong in CI.
5. **Fat jar as one layer**: every deploy pushes 20+ MB instead of a few KB.
6. **Runs as root.**
7. **Shell-form `CMD`**: `sh` is PID 1, Java never gets SIGTERM, gets SIGKILLed, in-flight requests are cut: exactly the deploy errors.
8. **Hard-coded `-Xmx1g`**: ignores the limit; with a 1 GiB limit it will be `OOMKilled`.

The fix is the Dockerfile from section 3, plus a `.dockerignore`:

```text
target/
.git/
.idea/
*.iml
.env
```

and `server.shutdown=graceful` in `application.properties`. To verify: a second `docker build` after editing one Java file only reruns from `COPY src`; `docker history <image>` shows an application layer of a few KB; `docker stop` finishes in a few seconds with "Graceful shutdown complete" and exit code 143 or 0.

Not run on my machine: the Docker daemon isn't running, so `docker build` and `docker stop` weren't tried. What did run is in exercise 2.
::::

### Exercise 2: Measure layered jars and graceful shutdown

**Task.** Without Docker: build a small Spring Boot app, run `extract --layers` and measure each layer. Then run the app from the extracted directory (as in a container) and check whether an in-flight request completes on SIGTERM.

::::deep[Solution to Exercise 2: commands, measurements and explanation]
App: Spring Boot 4.0.9, `spring-boot-starter-webmvc` + actuator, an endpoint `/slow` that sleeps 5 seconds, `server.shutdown=graceful`. JDK 21, macOS.

```text
$ ./mvnw -q package -DskipTests && ls -la target/*.jar
22017207  target/orders-0.0.1-SNAPSHOT.jar
$ java -Djarmode=tools -jar target/orders-0.0.1-SNAPSHOT.jar list-layers
dependencies
spring-boot-loader
snapshot-dependencies
application
$ java -Djarmode=tools -jar target/*.jar extract --layers --destination extracted
$ du -sh extracted/*
4.0K  extracted/application
 21M  extracted/dependencies
  0B  extracted/snapshot-dependencies
  0B  extracted/spring-boot-loader
```

`application` contains just a thin jar (`orders-0.0.1-SNAPSHOT.jar`) whose `Class-Path` points to `lib/`; `dependencies` contains `lib/*.jar`. Here `spring-boot-loader` is empty because the thin jar runs directly with `java -jar` without Spring Boot's launcher.

Running it as in a container (all layers merged into one directory), sending SIGTERM while `/slow` is in progress:

```text
$ java -jar orders-0.0.1-SNAPSHOT.jar &      # Started App in 0.654 seconds
$ curl localhost:8080/slow &                 # 5-second request
$ kill -TERM <pid>                           # one second later
$ curl localhost:8080/actuator/health        # new request: connection refused
done 200 5.014432s                           # the old request still completes
INFO ... GracefulShutdown : Commencing graceful shutdown. Waiting for active requests to complete
INFO ... GracefulShutdown : Graceful shutdown complete
```

Explanation: outside a container, `kill` goes straight to the JVM, so this always works. Inside a container it only repeats if Java is PID 1 (exec form). In shell form, SIGTERM goes to `sh` and nobody forwards it to Java. The in-container run wasn't tried because Docker isn't running on this machine.
::::

## Remember

- [ ] Container vs VM: namespaces isolate, cgroups limit, one shared kernel.
- [ ] Multi-stage Dockerfile; `COPY` dependencies before code; layered jars.
- [ ] Base image: JRE by default, distroless has no shell, Alpine uses musl.
- [ ] `OOMKilled` (137) is not `OutOfMemoryError`; `MaxRAMPercentage` via `JAVA_TOOL_OPTIONS`.
- [ ] Exec-form `ENTRYPOINT`, non-root, `server.shutdown=graceful`.
- [ ] `HEALTHCHECK` for Compose, probes for Kubernetes; deploy immutable tags.

## Useful phrases for interviews

- "Namespaces decide what a container can see; cgroups decide how much it can use."
- "A container is just a process on the host kernel, so it starts in milliseconds but isolates less than a VM."
- "Changing one layer invalidates every layer after it, so dependencies go before source code."
- "A multi-stage build keeps the JDK and Maven out of the runtime image."
- "With layered jars, a code change ships a few kilobytes instead of the whole fat jar."
- "We picked a JRE base image over Alpine to stay on glibc."
- "Distroless images have no shell, so the entrypoint must be in exec form."
- "Exit code 137 with OOMKilled is the kernel, not the JVM; the heap percentage was too high for the limit."
- "Use exec form so the JVM is PID 1 and receives SIGTERM."
- "We deploy by digest, because tags can be moved."

---

Self-compiled notes from official documentation and hands-on practice.
