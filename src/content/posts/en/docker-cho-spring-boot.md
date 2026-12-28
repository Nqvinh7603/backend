---
title: "Docker for Spring Boot: images, multi-stage Dockerfiles, the JVM in a container and Compose"
description: "A 1 GB image, an 8-minute build for one changed line, pods that get OOMKilled, and a few dozen failed requests on every deploy. We read a Dockerfile for Spring Boot piece by piece to see which line fixes which problem."
date: 2026-11-18
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker, container, dockerfile, spring-boot, docker-compose, jvm]
---

:::summary
Build in a stage with the JDK, run in another with only a JRE, and put things that rarely change first so Docker can reuse its earlier work. Size the heap with `-XX:MaxRAMPercentage=75` to leave room for memory outside the heap. Write `ENTRYPOINT` as an array so Java receives the stop signal and finishes the requests it is working on.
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

The order service has been running in Docker for a while and everyone complains. The image is 1 GB. Changing one line means waiting 8 minutes for a build. The pod has a 1 GiB limit and `-Xmx1g`, and gets `OOMKilled` every so often. Every deploy comes with 20 to 30 failed requests.

All four can be fixed in one file. Here is the fixed version, and the sections below follow it:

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

## Eight minutes for one line of code

Every `COPY` or `RUN` creates a layer. On the next build Docker reuses a layer if its input hasn't changed, but once one layer has to be redone, all the layers after it are redone too.

The old file copied all the source code first and downloaded libraries afterwards, so changing a comma downloaded everything again. Above, `pom.xml` goes in first, and `src` only after the libraries are there. `--mount=type=cache` also keeps the Maven repository between builds, so when `pom.xml` really changes, only the missing parts are downloaded. Add a `.dockerignore` that leaves out `target/` and `.git`.

## Leave behind what you don't need

The second `FROM` starts over from an image with only a JRE. The JDK, Maven and the source code stay in the first stage and never reach the image you run.

`extract --layers` splits the jar into four folders. Measured with Spring Boot 4.0.9, `dependencies` is 21 MB and `application` is only 4 KB. After a code change, the next deploy pushes just that 4 KB layer.

The base image `25-jre` is 117 MB compressed, and the Alpine one is 78 MB. The small one looks tempting, but it uses musl instead of glibc, and some native libraries will fail with `UnsatisfiedLinkError`. I stay on `25-jre` until those 40 MB become a real problem. If the team doesn't want to look after a Dockerfile, `./mvnw spring-boot:build-image` does most of this for you. So does Jib, which also runs on a CI without Docker.

## A 1 GiB limit and a 1 GiB heap

A container is an ordinary Linux process. The kernel hides some of what it can see (namespaces) and puts a ceiling on what it can use (cgroups). When it goes over the memory ceiling, the kernel kills it with exit code 137, and the log has nothing, because the JVM had no time to say anything.

The heap is only part of the JVM's memory. Metaspace, the stack of every thread and direct buffers all count towards that ceiling. `-Xmx1g` inside 1 GiB leaves them no room. `MaxRAMPercentage=75` gives the heap about 768 MB, and if you change the limit later, the heap follows. With nothing set, the JVM takes only 25%, which is a bit of a waste. Take 75 as a starting point and lower it for an app with many threads.

## Twenty requests lost on every deploy

When a version is replaced, Docker or Kubernetes sends SIGTERM to process number 1 in the container, waits a while, and kills it if it hasn't stopped. Writing `ENTRYPOINT java -jar app.jar` runs Java through a shell. Process number 1 is then usually the shell, which doesn't pass the signal on, and Java is killed while it is still answering customers. Some shells do step aside for Java, but don't let this depend on your base image.

With the array form, as in the last line of the Dockerfile, Java is process number 1. Since 3.4, Spring Boot finishes requests in progress before stopping by default; older versions need `server.shutdown=graceful`. JVM flags go in `JAVA_TOOL_OPTIONS`, which the JVM reads by itself, so you don't need a shell to expand `$JAVA_OPTS`. Working together with the load balancer is covered in [the graceful shutdown post](https://steelreed.com/en/posts/graceful-shutdown-spring-boot-khong-rot-request/).

## On your laptop, and before production

On your own machine, let a `compose.yaml` start PostgreSQL and Redis in the same versions as production. `depends_on` with `condition: service_healthy` makes the app wait until the database is ready. From inside a container, reach the database by its service name, because `localhost` there is the container itself.

A `HEALTHCHECK` that calls `curl` will fail, because `25-jre` has no `curl`. On Kubernetes, leave it out altogether, since Kubernetes uses its own probes. Finally, pin the base image to a specific version tag and have Trivy scan it in CI, because an image left alone for three months has new vulnerabilities even if you haven't changed a line.

## Exercises

### Exercise 1: Review a Dockerfile

The Dockerfile below takes 6 minutes to build after a one-line change, the image is over 600 MB, and every deploy has a few failed requests. Find at least six problems.

```dockerfile
FROM maven:3-eclipse-temurin-21
COPY . /app
WORKDIR /app
RUN mvn package
ENV JAVA_OPTS="-Xmx1g"
EXPOSE 8080
CMD java $JAVA_OPTS -jar target/orders-0.0.1-SNAPSHOT.jar
```

::::deep[Solution to Exercise 1]
1. There is only one stage, so the image you run carries the JDK, Maven, the source code and the `.m2` repository.
2. `COPY .` comes before the build step, so one changed line downloads every library again. There is no `.dockerignore` either.
3. The tag `maven:3-...` moves over time, and next month's build gives a different image.
4. `mvn package` runs the tests while building the image. It is slow, and tests with Testcontainers fail because there is no Docker in there. Run tests in their own CI step.
5. The fat jar sits in a single layer, so every deploy pushes more than 20 MB again.
6. It runs as root.
7. `CMD` is in shell form, so Java may never receive SIGTERM. This is where the failed requests come from.
8. `-Xmx1g` is fixed, and with a 1 GiB limit it will be `OOMKilled`.

The fixed version is the Dockerfile at the top of this post.
::::

### Exercise 2: Read an OOMKilled incident

The pod has `memory: 1Gi` and `JAVA_TOOL_OPTIONS=-Xmx1g`. `kubectl describe pod` says `OOMKilled`, exit 137, and there is no `OutOfMemoryError` in the log. The AI suggests raising `-Xmx` to `1500m`. What do you answer?

::::deep[Solution to Exercise 2]
The kernel killed the pod because the whole process went over 1 GiB: heap, metaspace, thread stacks, direct buffers and code cache together. The heap wasn't full, so the JVM had no reason to throw an `OutOfMemoryError`.

Raising `-Xmx` to `1500m` makes it worse, because now the heap alone is allowed to exceed the limit.

Remove `-Xmx`, set `-XX:MaxRAMPercentage=75`, and measure the part outside the heap with Native Memory Tracking. If the app really needs a bigger heap, raise the pod's limit and the heap will grow with it.
::::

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
