---
title: "What is a Dockerfile, and which instructions does a basic one contain?"
level: junior
access: free
order: 240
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
---

## Short answer

A **Dockerfile** is the recipe for an image: which base image, what to copy, which commands to run at build time, and which program runs when the container starts. `docker build` reads it top to bottom, **each instruction is a cached step**.

```mermaid
flowchart TD
  F["FROM: base image"] --> C["COPY: add files"]
  C --> R["RUN: runs at build<br/>makes a layer"]
  R --> M["ENV, WORKDIR, USER<br/>metadata only"]
  M --> E["ENTRYPOINT / CMD<br/>runs at start"]
```

**3 points to say:**

1. Only **`RUN`, `COPY`, `ADD`** create layers; when an instruction changes, **it and every one after it** rerun.
2. **`RUN` runs at build**, **`CMD`/`ENTRYPOINT` run at start**; prefer `COPY` over `ADD`, and `ENTRYPOINT` in **exec form**.
3. **`.dockerignore`** and **instruction order** (rarely-changing things first) decide build speed.

## 1. What does a minimal Dockerfile for Spring Boot look like?

```dockerfile
# base image with Java 25
FROM eclipse-temurin:25-jre
# working directory, created if missing
WORKDIR /app
# copy the jar from the build context
COPY target/app.jar app.jar
# documents the port the app listens on
EXPOSE 8080
# the program run when the container starts
ENTRYPOINT ["java", "-jar", "app.jar"]
```

```bash
docker build -t shop/order:1.0 .       # "." is the build context
docker run -d -p 8080:8080 shop/order:1.0
```

## 2. What do the common instructions do?

| Instruction | What it does |
|---|---|
| `FROM` | Picks the base image; several `FROM`s make a multi-stage build |
| `RUN` | Runs a command **at build time** (install packages, build code); the result becomes a layer |
| `COPY` / `ADD` | Puts files into the image; use `COPY`, since `ADD` also auto-extracts tars and downloads URLs |
| `ENV` / `ARG` | `ENV` exists at runtime too; `ARG` only at build time |
| `USER` | Runs as a non-root user |
| `CMD` / `ENTRYPOINT` | Run **when the container starts** |

## 3. How does `CMD` differ from `ENTRYPOINT`?

- **`ENTRYPOINT`**: the main program, hard to override (`--entrypoint`).
- **`CMD`**: default arguments; `docker run image <other command>` replaces it directly.
- Combined: `ENTRYPOINT ["java","-jar","app.jar"]` + `CMD ["--server.port=8080"]`.
- Always use the **exec form** (a JSON array); the shell form `ENTRYPOINT java -jar app.jar` runs through `/bin/sh`, and the JVM never receives SIGTERM to shut down cleanly.

## 4. What matters about the build context and the cache?

- `docker build .` sends **the whole directory** to the builder; add a **`.dockerignore`** (`.git`, `target/` if not needed, `node_modules`) to build faster and keep secrets out.
- Put **rarely changing instructions first** (installing dependencies) and frequently changing ones (copying code) last to reuse the cache.

## Follow-up questions

- **Does `EXPOSE` open the port on the host?** No, it is only documentation; publish with `-p` on `docker run`.
- **How do you write a production Spring Boot image?** Multi-stage, layered, non-root: see the advanced Dockerfile question.
- **Trap:** "A separate `RUN` per command is tidier." A `RUN apt-get update` separate from `RUN apt-get install` keeps a stale cached update layer; combine them in one `RUN` and clean the cache in the same command.

::::deep[Why deleting a file in a later layer does not shrink the image]
Layers only stack: `RUN curl -o big.tar ...` followed by `RUN rm big.tar` leaves the file inside the first layer, and the image is no smaller. Download, use and delete must happen **in the same `RUN`**, or do it in a build stage and `COPY --from=build` only the result into the runtime stage. Inspect layer sizes with `docker history <image>`.

The same goes for secrets needed at build time (a token for a private dependency): `ARG TOKEN` still shows up in `docker history`. Use a **BuildKit secret mount**: `RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci`, built with `docker build --secret id=npmrc,src=$HOME/.npmrc .`.
::::
