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

Day to day it's `build`, `run`, `ps`, `stop` and `rm` to run containers. When one dies, `ps -a` gives the exit code, `logs` shows what the app printed, and `inspect` shows its config and `OOMKilled`. When the disk fills up, `system df`, then `prune`.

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

## 1. Running a container, from `build` to `rm`

These five commands cover a container's whole life on a dev machine. `-d` runs it in the background, `-p` connects a port to your machine, `-e` passes an environment variable, and `--name` saves you from copying IDs into the later commands.

```bash
docker build -t shop/order:1.4.0 .
docker run -d --name order -p 8080:8080 -e SPRING_PROFILES_ACTIVE=dev shop/order:1.4.0
docker ps -a         # includes stopped containers
docker stop order    # sends SIGTERM, SIGKILL after 10 seconds
docker rm order
```

## 2. Find out why a container stopped

Don't `rm` it yet, because its logs go with it. Work down this list:

| Command | Tells you |
|---|---|
| `docker ps -a` | is it alive, what exit code |
| `docker logs --tail 200 order` | what the app printed before dying |
| `docker inspect order` | env vars, mounts, `OOMKilled` |
| `docker exec -it order sh` | files and network inside, while it is running |
| `docker stats` | CPU and RAM versus limits |

Exit code 1 is usually the app quitting on an error, and the log will say which. 137 is 128 + 9, a SIGKILL, most often for going over its RAM limit. 143 means it got SIGTERM and exited.

## 3. Free disk space with `docker system prune`

`docker system df` shows how much space images, containers, volumes and build cache take. Then `docker system prune` removes stopped containers, unused networks, untagged images and build cache. It leaves volumes alone.

## Follow-up questions

- **`stop` versus `kill`?** `stop` sends SIGTERM and waits; `kill` sends SIGKILL at once, so the app can't clean up.
- **Which command for Compose?** `docker compose` (v2); the old `docker-compose` v1 is no longer supported.
- **Exit 137 but `OOMKilled` is `false`?** It was `docker kill`ed, or `docker stop` ran out its 10 seconds because the app ignores SIGTERM.
- **Trap:** Adding `-a --volumes` to `prune` also removes every image and volume no container uses. Since Docker 23 that means anonymous volumes only; older versions delete named volumes too, database included.
