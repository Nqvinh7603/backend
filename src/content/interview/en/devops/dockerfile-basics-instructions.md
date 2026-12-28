---
status: hidden
title: "What is a Dockerfile, and which instructions does a basic one contain?"
level: junior
access: pro
order: 340
subtopic: docker
tags: [docker, dockerfile, image]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, docker-image-container-registry, container-vs-virtual-machine]
quiz:
  question: "A Dockerfile has `COPY . .` before the Maven dependency download step. Changing one line of code re-downloads every library. How do you fix it?"
  options:
    - "Change `COPY` to `ADD`, because `ADD` caches better"
    - "Merge every instruction into a single `RUN` so there is one layer"
    - "Copy `pom.xml` and fetch dependencies first, then `COPY` the code"
    - "Move the library download into `CMD` so it runs at start"
  answer: 2
  why: "When an instruction changes, it and every instruction after it rerun, so what changes often (code) goes after the dependency step. Moving it to `CMD` re-downloads on every container start, which is worse."
  wrong:
    - "`ADD` caches the same way as `COPY`: a changed file invalidates it and every step after it."
    - "With a single layer any change reruns everything, including the dependency download."
    - "`CMD` runs on every container start, so libraries would download on each startup instead of once at build."
---

## Short answer

A Dockerfile lists the steps to build an image: which base image, what to copy in, what runs at build time and what runs at container start. `docker build` goes top to bottom and caches each step.

```mermaid
flowchart TD
  F["FROM: base image"] --> C["COPY: add files"]
  C --> R["RUN: runs at build<br/>makes a layer"]
  R --> M["ENV, WORKDIR, USER<br/>metadata only"]
  M --> E["ENTRYPOINT / CMD<br/>runs at start"]
```

**3 points to say:**

1. A changed step reruns along with every step after it.
2. `RUN` at build, `CMD` at start.
3. Put rarely changing steps first.

## 1. Five instructions that run a Spring Boot app

After `mvn package`, the `target` folder holds `app.jar`. Another machine needs Java 25 and the right command to run it, so both go into the Dockerfile:

```dockerfile
# base image with Java 25
FROM eclipse-temurin:25-jre
WORKDIR /app
# copy the jar into the image
COPY target/app.jar app.jar
# only a note of the port the app listens on
EXPOSE 8080
# runs when the container starts
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Write `ENTRYPOINT` as an array, as above. As a plain string Docker runs it through a shell, so the stop signal can end at the shell and the JVM gets no chance to shut down cleanly.

## 2. What runs at build time and what runs at start

| Instruction | Does |
|---|---|
| `FROM` | picks the base image |
| `RUN` | runs at build time: install packages, build code |
| `COPY` | copies files into the image, use instead of `ADD` |
| `ARG` | a variable that exists only at build time |
| `ENV` | a variable for both build and run time |
| `ENTRYPOINT` | the main program when the container starts |
| `CMD` | default arguments, can be overridden in `docker run` |

## 3. One line of code changes, Maven downloads everything again

You see this when Maven builds inside Docker and `COPY . .` comes before the dependency download. The code changed, so the `COPY` step loses its cache and so does every step after it. Copy `pom.xml` and download the libraries first, then copy the code, and the next build reuses the library step.

Add a `.dockerignore` so `.git` and `node_modules` aren't sent to the build.

## Follow-up questions

- **Does `EXPOSE` open a port on the host?** No, it's a note; `-p` opens it.
- **Does deleting a file in a later step shrink the image?** No; download, use and delete must be in one `RUN`.
- **Need a token at build time (private Maven repo)?** `RUN --mount=type=secret`; `ARG` and `ENV` stay visible in `docker history`.
- **Trap:** Moving the library download into `CMD` does speed up the build, but every container start downloads it all again, and without a network the app won't come up.
