---
title: "How do you write a Dockerfile for Spring Boot that is small, builds fast and is secure?"
level: mid
access: pro
order: 110
tags: [docker, spring-boot, image]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, build-once-promote-artifact, jvm-container-crashloop-oomkilled-debug]
---

## Short answer

Use a multi-stage build: the build stage has the JDK and Maven, the runtime stage only a JRE. Split the fat jar into layers (dependencies, loader, snapshot, application) so a code change only rebuilds the smallest layer. Run as a non-root user, use the exec form of `ENTRYPOINT` so the JVM receives SIGTERM, pick a small base image (slim JRE or distroless), and deploy immutable tags (commit SHA or digest) instead of `latest`.

## Deep dive

```dockerfile
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline
COPY src src
RUN ./mvnw -q package -DskipTests && \
    java -Djarmode=tools -jar target/app.jar extract --layers --launcher --destination out

FROM eclipse-temurin:21-jre
RUN useradd -r -u 10001 app
WORKDIR /app
COPY --from=build /src/out/dependencies/ ./
COPY --from=build /src/out/spring-boot-loader/ ./
COPY --from=build /src/out/snapshot-dependencies/ ./
COPY --from=build /src/out/application/ ./
USER 10001
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
```

### Each decision

- **Layer order:** least-changing first. Copy `pom.xml` and fetch dependencies before `src` so they are cached. A 900 MB image that takes 8 minutes to build usually comes from a single stage with JDK + `.m2` and copying the whole repo before building; add `.dockerignore` and a BuildKit cache mount (`--mount=type=cache,target=/root/.m2`).
- **CMD vs ENTRYPOINT:** `ENTRYPOINT` is the main command, `CMD` supplies default arguments that can be overridden. The shell form (`ENTRYPOINT java -jar app.jar`) runs under `/bin/sh` as PID 1, SIGTERM never reaches the JVM, and there is no graceful shutdown.
- **COPY vs ADD:** use `COPY`; `ADD` auto-extracts tarballs and fetches URLs, which is surprising.
- **Non-root:** if a container escapes to the host, root is a disaster; Kubernetes can enforce `runAsNonRoot`.
- **Alpine or distroless:** Alpine uses musl, which has caused JVM and DNS differences; distroless (glibc, no shell) is small with few CVEs but harder to debug — use `kubectl debug` with an ephemeral container.

## Tips & follow-ups

- `latest` hides which version is running, gives rollback nothing to anchor on, and with `IfNotPresent` a node may run a stale image.
- Dockerfile-free alternatives: `./mvnw spring-boot:build-image` (Buildpacks) or Jib, both layer automatically.
- Strong signal: use jlink for a minimal JRE, or CDS/AOT cache to cut startup time.
- **Common misconception:** the smallest image is always the best; debuggability, libc compatibility and CVE patching cost matter too.
