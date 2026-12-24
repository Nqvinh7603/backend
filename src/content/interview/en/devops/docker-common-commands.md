---
status: hidden
title: "Which Docker commands do you use every day, and what for?"
level: junior
access: pro
order: 330
subtopic: docker
tags: [docker, cli]
posts: [docker-cho-spring-boot]
related: [docker-image-container-registry, dockerfile-basics-instructions, docker-compose-when-to-use]
quiz:
  question: "A container just died and `docker ps -a` shows exit code 137. What does that suggest?"
  options:
    - "The app finished normally after completing its work"
    - "The image does not exist, so Docker could not run the container"
    - "The app threw an exception on startup and exited by itself"
    - "The process was SIGKILLed, usually for exceeding its memory limit"
  answer: 3
  why: "137 = 128 + 9 (SIGKILL): the process was killed from outside, most often by OOM; `docker inspect` shows whether OOMKilled is set. An app exiting on an exception usually returns exit code 1."
  wrong:
    - "A normal finish gives exit code 0."
    - "With no image, Docker fails at pull time and never creates the container, so there is no exit code 137."
    - "An app exiting on an exception usually returns 1; 137 means it was killed from outside."
---

## Short answer

Group commands by job: **images** (`build`, `pull`, `push`), **containers** (`run`, `ps`, `stop`, `rm`), **debugging** (`logs`, `inspect`, `exec`, `stats`), **cleanup** (`system df`, `prune`). Most important is **diagnosing a failing container**.

```mermaid
flowchart TD
  A["docker ps -a<br/>alive? exit code?"] --> B["docker logs<br/>output before death?"]
  B --> C["docker inspect<br/>env, mounts, OOMKilled"]
  C --> D["docker exec -it sh<br/>look inside"]
  D --> E["docker stats<br/>CPU, RAM vs limit"]
```


**3 points to say:**

1. `run -d -p -e --name` to start.
2. Debug: `ps -a`, `logs`, `inspect`.
3. Exit code 137 means SIGKILL.

## 1. Running and managing containers?

Like a washing machine: pick a program and start it (`run`), see which machines are running (`ps`), stop one (`stop`), clear it out (`rm`).

```bash
docker build -t shop/order:1.4.0 .
docker run -d --name order -p 8080:8080 -e SPRING_PROFILES_ACTIVE=dev shop/order:1.4.0
docker ps -a         # includes stopped containers
docker stop order    # sends SIGTERM, SIGKILL after 10 seconds
docker rm order
```

## 2. What do you check when a container fails?

| Command | Answers |
|---|---|
| `docker ps -a` | is it alive, what exit code |
| `docker logs --tail 200 order` | what the app printed before dying |
| `docker inspect order` | env vars, mounts, `OOMKilled` |
| `docker exec -it order sh` | look at files, test the network inside |
| `docker stats` | CPU and RAM versus limits |

Exit code **137** = SIGKILL, usually from exceeding RAM; **143** = got SIGTERM and exited; **1** is usually the app exiting on an error.

## 3. Cleaning up safely?

Check `docker system df` first, then `docker system prune` removes stopped containers, untagged images and build cache.

## Follow-up questions

- **`stop` versus `kill`?** `stop` sends SIGTERM and waits; `kill` sends SIGKILL at once, so the app can't clean up.
- **Which command for Compose?** `docker compose` (v2); the old `docker-compose` v1 is no longer supported.
- **Exit 137 but `OOMKilled` is `false`?** It was `docker kill`ed, or `docker stop` ran out its 10 seconds because the app ignores SIGTERM.
- **Trap:** "`docker system prune -a --volumes` to clean everything." It removes every image and volume no container uses: anonymous volumes only on Docker 23+, but named volumes holding database data on older versions.
