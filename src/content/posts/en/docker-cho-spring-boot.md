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
A container is a Linux process that shares the host kernel, so it starts in milliseconds. The kernel isolates it with **namespaces** and limits its resources with **cgroups**.

| Mechanism | What it does | Example |
| --- | --- | --- |
| Namespace | Limits what a process can see | Own `pid`, `net`, `mnt` |
| Cgroup | Limits and counts resources | `memory.max`, `cpu.max` |
| Virtual machine | Own kernel, stronger isolation | More RAM, slow start |

### Dockerfile instruction order and the layer cache
Every `RUN` and `COPY` creates a **layer**. When one changes, every layer after it is rebuilt, so rarely changed parts go first.

- Copy `pom.xml` and run `dependency:go-offline` first
- Copy `src` later to avoid downloading libraries again
- `--mount=type=cache,target=/root/.m2` keeps the Maven repository
- `.dockerignore` leaves out `target/` and `.git`

### Multi-stage Dockerfile: build with the JDK, run on the JRE
The build stage has the JDK and Maven, and the run stage has only the JRE and the jar split by `extract --layers`. A code change pushes only the 4 KB `application` layer.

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

### Choosing a base image for Java
The base image decides the size, how many vulnerabilities you patch and how you debug. The safe default is the JRE on Ubuntu.

| Base image | Size | Watch out |
| --- | --- | --- |
| `25-jre` | 117 MB | Uses glibc, the safe default |
| `25-jre-alpine` | 78 MB | musl can break native libraries, DNS |
| distroless | Close to Alpine | Uses glibc, has no shell |

### Limiting the JVM heap in a container
The JVM reads the cgroup limit and takes 25% of it as heap by default. `MaxRAMPercentage=75` gives a larger heap and still leaves room outside it.

- The JVM reads flags from `JAVA_TOOL_OPTIONS`, no shell needed
- `-XX:+ExitOnOutOfMemoryError` makes the JVM exit on a full heap
- `OOMKilled` (code 137) means the kernel killed a process over its limit
- `-Xmx` equal to the limit often gets the pod `OOMKilled`

### Graceful shutdown and the exec form of ENTRYPOINT
Docker and Kubernetes send **SIGTERM** to PID 1, wait, then send SIGKILL. Write `ENTRYPOINT` in exec form so Java is PID 1. Since Spring Boot 3.4, graceful shutdown is on by default.

```mermaid
flowchart TD
  A["docker stop / rollout"] --> B["SIGTERM to PID 1"]
  B -->|"shell form"| C["sh swallows the signal"]
  C --> D["SIGKILL: requests cut"]
  B -->|"exec form"| E["Java gets SIGTERM"]
  E --> F["Finish requests, refuse new ones"]
```

### Remember
- Containers share the host kernel, isolated by namespaces and limited by cgroups.
- Copy `pom.xml` first and the source code later.
- Production images use a JRE, a non-root user and an exec-form `ENTRYPOINT`.
- Deploy fixed tags or digests, never `latest`.
### Interview points
- Container vs VM? → A container shares the host kernel, a VM has its own.
- Why is the image build slow? → Code is copied before libraries download, so every edit loses the cache.
- `OOMKilled` vs `OutOfMemoryError`? → The kernel causes the first, the JVM throws the second.
### Common mistakes
- A shell-form `ENTRYPOINT` keeps SIGTERM from Java, so deploys cut requests.
- A `HEALTHCHECK` calling `curl` in an image without `curl`.
- Calling `localhost` instead of the service name in Docker Compose.
::::

The order service's Docker image is 1 GB, and changing one line means waiting 8 minutes for a build. The pod with a 1 GiB limit and `-Xmx1g` gets `OOMKilled` every so often, and every deploy comes with 20 to 30 failed requests. All four can be fixed in one file:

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

## Copy pom.xml before src so Docker can reuse its cache

**Put what rarely changes first. Once one layer has to be redone, every layer after it is redone too.**

Every `COPY` or `RUN` creates a layer. The old file copied the source before downloading libraries, so changing a comma downloaded everything again.

- Copy `pom.xml` and download libraries first, then copy `src`.
- `--mount=type=cache` keeps the Maven repository, so a changed `pom.xml` downloads only the missing parts.
- Add a `.dockerignore` that leaves out `target/` and `.git`.

## Use a multi-stage build so the final image has only a JRE

**The second `FROM` starts over from an image with only a JRE, so the JDK, Maven and source code never reach the image you run.**

`extract --layers` splits the jar into four folders. With Spring Boot 4.0.9, `dependencies` is 21 MB and `application` only 4 KB, so a code change pushes just the 4 KB layer.

| Base image | Compressed | Note |
| --- | --- | --- |
| `25-jre` | 117 MB | Stay on it until the 40 MB difference is a real problem |
| Alpine | 78 MB | Uses musl instead of glibc; some native libraries fail with `UnsatisfiedLinkError` |

If you don't want to maintain a Dockerfile, use `./mvnw spring-boot:build-image`, or Jib if your CI has no Docker.

## Size the heap with MaxRAMPercentage to avoid OOMKilled

**The heap is only part of the JVM's memory, so leave room inside the limit for the rest.**

Metaspace, the stack of every thread and direct buffers count towards the limit too. Go over it and the kernel kills the process with exit code 137, with no error in the app's log.

| 1 GiB limit | Result |
| --- | --- |
| `-Xmx1g` | No room for memory outside the heap |
| Nothing set | The heap gets only 25%, and most of the limit usually goes unused |
| `MaxRAMPercentage=75` | About 768 MB of heap, which follows the limit |

Take 75 as a starting point and lower it for an app with many threads.

## Write ENTRYPOINT in exec form so Java receives SIGTERM

**Write `ENTRYPOINT` as an array so that Java is process number 1 and gets the stop signal.**

When a version is replaced, Docker or Kubernetes sends SIGTERM to process number 1, waits a while, then kills it. With `ENTRYPOINT java -jar app.jar`, that process is usually a shell. It doesn't pass the signal on, so Java is killed while still answering.

- Since 3.4, Spring Boot finishes requests before stopping by default; older versions need `server.shutdown=graceful`.
- Put JVM flags in `JAVA_TOOL_OPTIONS`, which the JVM reads by itself without a shell.

Working together with the load balancer is covered in [the graceful shutdown post](https://steelreed.com/en/posts/graceful-shutdown-spring-boot-khong-rot-request/).

## Docker Compose for development, Trivy image scans in CI

**Use Compose to run production's versions of PostgreSQL and Redis on your machine, and scan images in CI to catch new vulnerabilities.**

- `depends_on` with `condition: service_healthy` makes the app wait until the database is ready.
- Inside a container, reach the database by its service name, because `localhost` is the container itself.
- A `HEALTHCHECK` that calls `curl` will fail, because `25-jre` has no `curl`. Kubernetes uses its own probes, so leave `HEALTHCHECK` out there.
- Pin the base image to a specific version tag and scan it with Trivy, because an old image usually picks up new vulnerabilities even if you changed nothing.

## Exercises

### Exercise 1: Find the problems in a Dockerfile

The Dockerfile below takes 6 minutes to build after a one-line change, the image is over 600 MB, and every deploy has a few failed requests. Find at least six problems.

```dockerfile
FROM maven:3-eclipse-temurin-25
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

### Exercise 2: Find out why a pod was OOMKilled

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
