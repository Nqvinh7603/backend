---
title: "How do you write a Dockerfile for Spring Boot that is small, builds fast and is secure?"
level: mid
access: pro
order: 290
subtopic: docker
tags: [docker, spring-boot, image]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, ci-cd-pipeline-stages-spring-boot, jvm-container-crashloop-oomkilled-debug, dockerfile-basics-instructions]
---

## Short answer

Use a **multi-stage build**: the build stage has JDK and Maven, the runtime stage **only a JRE**. Split the fat jar into **layers** (dependencies, loader, snapshot, application) so a code change rebuilds only the smallest layer. Run as **a non-root user**, use the **exec form** of `ENTRYPOINT` so the JVM receives SIGTERM, keep the base image small, and deploy by **immutable tag** (commit SHA or digest) instead of `latest`.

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

## Summary

- Multi-stage: JDK to build, JRE to run.
- Layers by rate of change, dependencies before code.
- Non-root, exec-form ENTRYPOINT.
- Immutable SHA/digest tags, never `latest`.

## Follow-up questions

- **Why avoid `latest`?** You can't tell which version runs, rollback has no anchor, and `IfNotPresent` may use a stale image on a node.
- **Can you skip writing a Dockerfile?** `./mvnw spring-boot:build-image` (Buildpacks) or Jib, both layer automatically.
- **Trap:** "The smallest image is always best." Debuggability, libc compatibility and CVE patching cost matter too.

::::deep[Cutting startup time]
**jlink** builds a JRE with only the modules the app needs, shrinking the image. **CDS / AOT cache** (Class Data Sharing; Java 25 has the AOT cache from JEPs 483/514/515) stores loaded classes and profiles from a training run, cutting startup time considerably. Spring Boot can produce a CDS archive with `-Dspring.context.exit=onRefresh` during the image build.
::::
