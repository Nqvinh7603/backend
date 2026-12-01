---
title: "How do you write a Dockerfile for Spring Boot that is small, builds fast and is secure?"
level: mid
access: pro
order: 290
subtopic: docker
tags: [docker, spring-boot, image]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, ci-cd-pipeline-stages-spring-boot, jvm-container-crashloop-oomkilled-debug, dockerfile-basics-instructions]
quiz:
  question: "A Spring Boot image uses `ENTRYPOINT java -jar app.jar` (shell form). What happens when Kubernetes stops the pod?"
  options:
    - "SIGTERM never reaches the JVM (the shell is PID 1); it gets SIGKILLed later"
    - "The container fails to start because Kubernetes forbids shell form"
    - "The JVM receives SIGTERM twice and stops abruptly in the middle of requests"
    - "Nothing: shell form and exec form handle signals exactly the same"
  answer: 0
  why: "Shell form runs through `/bin/sh` as PID 1, so SIGTERM never reaches the JVM, there is no graceful shutdown, and it is SIGKILLed after the grace period. Exec form makes the JVM PID 1 so it gets signals directly."
---

## Short answer

Use a **multi-stage build**: the build stage has the JDK and Maven, the runtime stage has **only a JRE**; split the fat jar into **layers** so a code change only rebuilds the smallest layer. Run as **non-root**, `ENTRYPOINT` in **exec form**, deploy by an **immutable tag**.

```mermaid
flowchart TD
  B["Build stage: JDK + Maven"] --> J["Fat jar"]
  J -->|"extract layers"| L["dependencies, loader,<br/>snapshot, application"]
  L --> R["Runtime stage: JRE only"]
  R --> U["USER non-root<br/>exec-form ENTRYPOINT"]
  U --> T["Tag by commit SHA"]
```

**3 points to say:**

1. **Multi-stage**: JDK to build, **JRE to run**, so the image is small with fewer CVEs.
2. Layer by rate of change: **dependencies first, code last**, so a code change doesn't reship hundreds of MB of libraries.
3. **Non-root**, exec-form `ENTRYPOINT` so the **JVM receives SIGTERM**, immutable tags by **SHA/digest**, never `latest`.

## 1. A sample Dockerfile

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline          # cache dependencies before copying src
COPY src src
RUN ./mvnw -q package -DskipTests && \
    java -Djarmode=tools -jar target/app.jar extract --layers --launcher --destination out

FROM eclipse-temurin:25-jre
RUN useradd -r -u 10001 app
WORKDIR /app
COPY --from=build /src/out/dependencies/ ./
COPY --from=build /src/out/spring-boot-loader/ ./
COPY --from=build /src/out/snapshot-dependencies/ ./
COPY --from=build /src/out/application/ ./
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

## 2. Why each decision?

- **Layer order**: least-changing first; copy `pom.xml` and fetch dependencies before `src` so they're cached.
- **Exec-form ENTRYPOINT**: the shell form runs through `/bin/sh` as PID 1, SIGTERM never reaches the JVM, no graceful shutdown. `CMD` is just overridable default arguments.
- **COPY over ADD**: `ADD` auto-extracts tars and fetches URLs, which is surprising.
- **Non-root**: if a container escapes to the host, root is a disaster; Kubernetes can enforce `runAsNonRoot`.

## 3. A 900 MB image and 8-minute build: what to fix?

- Usually **a single stage** with JDK + `.m2`, and **copying the whole repo before building**.
- Add a **`.dockerignore`**, multi-stage, and a BuildKit cache mount: `--mount=type=cache,target=/root/.m2`.

## 4. Alpine or distroless?

| | Alpine | Distroless |
|---|---|---|
| libc | musl (has caused JVM and DNS differences) | glibc |
| Shell | Yes | No |
| CVEs, size | Small | Small, few CVEs |
| Debugging | Easy | Hard: use `kubectl debug` with an ephemeral container |

## Follow-up questions

- **Why avoid `latest`?** You can't tell which version runs, rollback has no anchor, and `IfNotPresent` may use a stale image on a node.
- **Can you skip writing a Dockerfile?** `./mvnw spring-boot:build-image` (Buildpacks) or Jib, both layer automatically.
- **Trap:** "The smallest image is always best." Debuggability, libc compatibility and CVE patching cost matter too.

::::deep[Cutting startup time]
**jlink** builds a JRE with only the modules the app needs, shrinking the image. **CDS / AOT cache** (Class Data Sharing; Java 25 has the AOT cache from JEPs 483/514/515) stores loaded classes and profiles from a training run, cutting startup time considerably. Spring Boot can produce a CDS archive with `-Dspring.context.exit=onRefresh` during the image build.
::::
