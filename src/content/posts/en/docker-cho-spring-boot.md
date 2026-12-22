---
title: "Docker for Spring Boot: images, multi-stage Dockerfiles, the JVM in a container and Compose"
description: "What a container is (namespaces, cgroups), layers and the build cache, a multi-stage Dockerfile with layered jars, choosing a base image, JVM memory, non-root users, PID 1 and graceful shutdown, healthchecks, Docker Compose for local development and image vulnerability scanning."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker, container, dockerfile, spring-boot, docker-compose, jvm]
---

:::summary
```mermaid
flowchart LR
  subgraph VM["Virtual machine"]
    H1["Hypervisor"] --> G1["Guest kernel"] --> A1["JVM A"]
  end
  subgraph CT["Container"]
    K["One host Linux kernel"] --> C1["JVM A (namespaces + cgroups)"]
    K --> C2["JVM B (namespaces + cgroups)"]
  end
```

- A container is an **ordinary Linux process**: namespaces limit what it sees, cgroups limit its resources, and it shares the host kernel.
- An image is a stack of read-only layers; what changes rarely (JRE, dependencies) goes first, code last.
- Build in a separate stage and split the jar with `extract --layers`: a code change pushes a few-KB layer instead of a 22 MB fat jar.
- JVM: set `-XX:MaxRAMPercentage` (often 75) instead of a hard `-Xmx`; `OOMKilled` (137) means the kernel killed it.
- A shell-form `ENTRYPOINT` keeps Java from receiving SIGTERM, so deploys cut requests.

**Read on if:** your image is over 500 MB, builds take minutes per one-line change, or deploys drop requests.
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
FROM eclipse-temurin:25-jdk AS build
# ... mvnw package + extract --layers
FROM eclipse-temurin:25-jre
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
| `25-jre` | 117 MB | glibc, the safe default |
| `25-jre-alpine` | 78 MB | musl: native library, DNS issues |
| distroless | Close to Alpine | glibc, no shell |

### JVM memory in a container
The JVM reads the cgroup limit and uses 25% for heap by default. Set **`MaxRAMPercentage=75`** to leave room for metaspace, thread stacks and direct buffers.

- Pass flags via `JAVA_TOOL_OPTIONS`, no shell needed
- `-XX:+ExitOnOutOfMemoryError` to die cleanly and restart
- `OOMKilled` (137): the kernel killed it, RSS beat the limit
- `-Xmx` equal to the limit: the pod restarts in cycles

### Shutting down cleanly on deploy
Docker and Kubernetes send **SIGTERM** to PID 1, wait, then SIGKILL. Use the **exec** form of `ENTRYPOINT` so Java is PID 1; Spring Boot 3.4+ shuts down gracefully by default, older versions need `server.shutdown=graceful`.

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

## 1. The problem

A 1 GB Spring Boot image takes 8 minutes to build after a one-line change. The pod gets `OOMKilled` with `-Xmx1g` and a 1 GiB limit. Every deploy produces 20–30 failed requests because containers are killed mid-flight.

## 2. Key idea

A container isn't a VM: the kernel gives a process its own world with **namespaces** (`pid`, `net`, `mnt`, `user`) and caps CPU and RAM with **cgroups** (`memory.max`, `cpu.max`). An image is a stack of read-only **layers**; when one changes, every later layer rebuilds, so rarely changing things go first.

| Base image | Compressed (amd64) | Shell | Notes |
| --- | --- | --- | --- |
| `eclipse-temurin:25-jdk` | 151 MB | yes | build only |
| `eclipse-temurin:25-jre` | 117 MB | yes | glibc, the safe default |
| `eclipse-temurin:25-jre-alpine` | 78 MB | yes | musl: native libraries may hit `UnsatisfiedLinkError` |
| `gcr.io/distroless/java25-debian13` | 73 MB | **no** | glibc, `:nonroot` tag |

### 2.1 What builds the image?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Hand-written multi-stage Dockerfile | you want full control | the team won't patch base images itself |
| Buildpacks (`spring-boot:build-image`) | you want layers, non-root and a memory calculator built in | CI has no Docker daemon |
| Jib | CI has no Docker daemon | you need arbitrary `RUN` steps |
| Containers (versus VMs) | many services per host, fast startup | you need a strong security boundary (use VMs, gVisor, Kata) |

## 3. Dockerfile

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -ntp package -DskipTests \
 && java -Djarmode=tools -jar target/*.jar extract --layers --destination /extracted

FROM eclipse-temurin:25-jre
RUN groupadd --system app && useradd --system --gid app --no-create-home app
WORKDIR /app
COPY --from=build /extracted/dependencies/ ./
COPY --from=build /extracted/spring-boot-loader/ ./
COPY --from=build /extracted/snapshot-dependencies/ ./
COPY --from=build /extracted/application/ ./
USER app
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
ENTRYPOINT ["java", "-jar", "orders-0.0.1-SNAPSHOT.jar"]
```

`extract --layers` (Spring Boot 3.3+) splits the jar into four layers. Measured on Spring Boot 4.0.9: `dependencies` 21 MB, `application` 4 KB. Add a `.dockerignore` excluding `target/` and `.git`.

::::deep[PID 1, healthchecks, Compose and vulnerability scans]
- **PID 1**: a shell-form `ENTRYPOINT java -jar app.jar` makes `sh` PID 1, which swallows SIGTERM; Java gets SIGKILLed after the grace period and in-flight requests are cut. Exec form (a JSON array) makes Java PID 1.
- The JVM reads `JAVA_TOOL_OPTIONS` itself, so no shell expansion of `$JAVA_OPTS` is needed.
- **OOMKilled (137)** is the kernel killing the process for RSS above `memory.max`, with no stack trace; `OutOfMemoryError` is thrown by the JVM and shows in logs.
- `HEALTHCHECK CMD curl ...` silently fails in images without `curl` (distroless, `eclipse-temurin:25-jre`). Kubernetes ignores `HEALTHCHECK` and uses probes.
- **Compose for dev**: PostgreSQL and Redis at production versions, `depends_on` with `condition: service_healthy`.
- Pin tags (and digests); scan images with Trivy in CI and block fixable critical CVEs.
::::

## 4. Working with AI

**Hand to AI:** multi-stage Dockerfiles, `.dockerignore`, a dev `compose.yaml`, reading `docker history` and Trivy output.

**Check yourself in AI-written code:**

- [ ] Multiple stages; the runtime stage has only a JRE and the layered jar.
- [ ] `COPY pom.xml` and dependency download happen before `COPY src`.
- [ ] `ENTRYPOINT` is exec form; Spring Boot below 3.4 sets `server.shutdown=graceful`.
- [ ] It runs as a non-root user; the base image tag is pinned.
- [ ] No `-Xmx` equal to the memory limit; `MaxRAMPercentage` instead.

## 5. Exercises

### Exercise 1: Review a Dockerfile

The Dockerfile below takes 6 minutes per one-line change, the image is over 600 MB, and every deploy drops a few requests. Find at least six problems.

```dockerfile
FROM maven:3-eclipse-temurin-21
COPY . /app
WORKDIR /app
RUN mvn package
ENV JAVA_OPTS="-Xmx1g"
EXPOSE 8080
CMD java $JAVA_OPTS -jar target/orders-0.0.1-SNAPSHOT.jar
```

::::deep[Solution 1]
1. **One stage**: the runtime image carries the JDK, Maven, source code and the `.m2` cache.
2. **`COPY .` before building**: one changed line re-downloads every dependency; no `.dockerignore`.
3. **A floating `maven:3-...` tag**: next month builds a different image.
4. **`mvn package` runs the tests** during the image build: slow, and Testcontainers fails without Docker. Tests belong in CI.
5. **A single-layer fat jar**: every deploy pushes 20+ MB again.
6. **Runs as root.**
7. **Shell-form `CMD`**: `sh` is PID 1, Java never gets SIGTERM, requests get cut: exactly the deploy errors.
8. **Hard `-Xmx1g`**: with a 1 GiB limit it will be `OOMKilled`.

The fix is the Dockerfile in section 3.
::::

### Exercise 2: Read an OOMKilled incident

A pod has `memory: 1Gi` and `JAVA_TOOL_OPTIONS=-Xmx1g`. `kubectl describe pod` shows `OOMKilled`, exit 137; the logs have no `OutOfMemoryError`. The AI suggests raising `-Xmx` to `1500m`. What do you answer?

::::deep[Solution 2]
- The kernel killed it because RSS (heap + metaspace + thread stacks + direct buffers + code cache) exceeded 1 GiB; the JVM never threw `OutOfMemoryError` because the heap wasn't full.
- Raising `-Xmx` to 1500m makes it worse: the heap may now exceed the limit by itself.
- Fix: drop the hard `-Xmx`, set `-XX:MaxRAMPercentage=75` (~768 MB heap), measure off-heap memory with Native Memory Tracking; if you need a bigger heap, raise the **limit**, not `-Xmx`.
::::

## Summary

- A container is a process with namespaces and cgroups, sharing the host kernel.
- Rarely changing things first in the Dockerfile; multi-stage builds with a layered jar.
- The default base is a JRE on glibc; Alpine uses musl.
- `MaxRAMPercentage` instead of a hard `-Xmx`; `OOMKilled` is the kernel.
- Exec-form `ENTRYPOINT`, non-root user, graceful shutdown.

Further reading: [Virtual memory, page cache and the JVM](/en/posts/bo-nho-ao-page-cache-va-jvm).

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
