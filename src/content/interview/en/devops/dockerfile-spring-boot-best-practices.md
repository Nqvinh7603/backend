---
status: hidden
title: "How do you write a Dockerfile for Spring Boot that is small, builds fast and is secure?"
level: mid
access: pro
order: 400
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
  wrong:
    - "Kubernetes does not forbid shell form; the container runs fine and the problem only shows at shutdown."
    - "The kubelet sends SIGTERM once, and it stops at the shell instead of reaching the JVM."
    - "Shell form runs through `/bin/sh -c`, so the shell is PID 1; in exec form the JVM is PID 1 and gets signals directly."
---

## Short answer

Use a multi-stage build: the first stage has the JDK and Maven to build, the second only a JRE to run. Split the jar into library and code layers so a code change ships only the small part. Run as a normal user, with an array-form `ENTRYPOINT`.

```mermaid
flowchart TD
  B["Build stage: JDK + Maven"] --> J["Fat jar"]
  J -->|"extract layers"| L["dependencies, loader,<br/>snapshot, application"]
  L --> R["Runtime stage: JRE only"]
  R --> U["USER non-root<br/>exec-form ENTRYPOINT"]
  U --> T["Tag by commit SHA"]
```

**3 points to say:**

1. JDK to build, JRE to run.
2. Libraries first, code after.
3. Non-root, array-form `ENTRYPOINT`.

## 1. Multi-stage build with a layered jar

Change a line in `src` and build again with this file. The `go-offline` step comes before `COPY src`, so it is served from cache and Maven doesn't download the libraries again. In the second stage the `dependencies` layer is unchanged too and only `application` is new, which keeps push and pull small.

```dockerfile
FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN ./mvnw -q dependency:go-offline          # cache libraries before copying code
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

The JDK, Maven and the source code stay behind in the `build` stage; the final image has none of them.

## 2. Handle SIGTERM correctly and run as non-root

When Kubernetes stops a pod, the kubelet sends SIGTERM to PID 1. With an array-form `ENTRYPOINT`, PID 1 is the JVM, so Spring Boot gets the signal and finishes the requests in progress. In shell form PID 1 is `/bin/sh`, the signal never reaches the JVM, and SIGKILL cuts it off when the grace period ends.

`USER 10001` means that whoever breaks into the app doesn't start out as root in the container. Tag the image with the commit SHA, so a look at the pod tells you which code is running and which version to roll back to.

## Follow-up questions

- **A 900 MB image that builds in 8 minutes?** Usually one stage with JDK and `.m2`; add `.dockerignore` and multi-stage.
- **Can you skip the Dockerfile?** `./mvnw spring-boot:build-image` or Jib, which split layers for you.
- **CI still downloads every library on each build?** A fresh runner has no layer cache; push the cache to a registry with `docker buildx build --cache-to` / `--cache-from`.
- **Trap:** Pick a base image only because it is the smallest and you may find, mid-incident, that it has no shell to look around with. Weigh debugging and security patching too.
