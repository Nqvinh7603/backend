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

A **Dockerfile** is the recipe for an image: which base image, what to copy in, which commands run at build time, and which program runs when the container starts. `docker build` reads top to bottom, and **each instruction is a cached step**.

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

## 1. A minimal Dockerfile for Spring Boot?

Like a recipe written step by step: change an ingredient at one step and everything from that step on must be cooked again.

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

## 2. Common instructions?

| Instruction | Does |
|---|---|
| `FROM` | picks the base image |
| `RUN` | runs a command **at build time** (install packages, build code) |
| `COPY` | copies files into the image (use instead of `ADD`) |
| `ENV` / `ARG` | `ENV` also exists at runtime; `ARG` only at build |
| `CMD` / `ENTRYPOINT` | runs **when the container starts** |

`ENTRYPOINT` is the main program; `CMD` is default arguments, easy to override. Always use the **JSON array form**, or the JVM runs through a shell and misses the stop signal.

## 3. How do you build fast?

- Add a **`.dockerignore`** (`.git`, `node_modules`) so extra files aren't sent.
- Copy `pom.xml` and download libraries **first**, copy code **after**: editing code doesn't re-download libraries.

## Follow-up questions

- **Does `EXPOSE` open a port on the host?** No, it's a note; `-p` opens it.
- **Does deleting a file in a later step shrink the image?** No; download, use and delete must be in one `RUN`.
- **Need a token at build time (private Maven repo)?** `RUN --mount=type=secret`; `ARG` and `ENV` stay visible in `docker history`.
- **Trap:** "Put `COPY . .` at the top for simplicity." Editing one line of code then reruns every later step, including the library download.
