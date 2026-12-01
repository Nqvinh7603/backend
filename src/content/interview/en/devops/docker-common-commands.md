---
title: "Which Docker commands do you use every day, and what for?"
level: junior
access: free
order: 230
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
---

## Short answer

Group the commands by lifecycle: **image** (`build`, `pull`, `push`), **container** (`run`, `ps`, `stop`, `rm`), **debugging** (`logs`, `inspect`, `exec`, `stats`), **cleanup** (`system df`, `prune`). The interviewer wants to hear that you can **diagnose a failing container**.

```mermaid
flowchart TD
  A["docker ps -a<br/>alive? exit code?"] --> B["docker logs<br/>output before death?"]
  B --> C["docker inspect<br/>env, mounts, OOMKilled"]
  C --> D["docker exec -it sh<br/>look inside"]
  D --> E["docker stats<br/>CPU, RAM vs limit"]
```

**3 points to say:**

1. Run a container: `docker run -d -p 8080:8080 -e ... --name order <image>`; images go through `build`, `tag`, `push`, `pull`.
2. Debug in order **`ps -a` → `logs` → `inspect` → `exec` → `stats`**, and read the **exit code** (137 is SIGKILL).
3. Cleanup: check `system df` first, `prune` selectively; **`--volumes` also deletes DB data**.

## 1. Working with images?

```bash
docker build -t shop/order:1.4.0 .          # build from the Dockerfile in this directory
docker images                               # list local images
docker pull postgres:18                     # download from a registry
docker tag shop/order:1.4.0 ghcr.io/acme/order:1.4.0
docker push ghcr.io/acme/order:1.4.0        # needs docker login first
```

## 2. Running and managing containers?

```bash
docker run -d --name order -p 8080:8080 -e SPRING_PROFILES_ACTIVE=dev shop/order:1.4.0
docker ps            # running;  docker ps -a: stopped containers too
docker stop order    # sends SIGTERM, SIGKILL after 10 seconds
docker rm order      # remove the container (add -f if it is running)
docker run --rm -it eclipse-temurin:25-jre bash   # try something, removed on exit
```

## 3. What do you look at when a container fails?

| Command | Answers |
|---|---|
| `docker ps -a` | Is it alive, what was the exit code |
| `docker logs -f --tail 200 order` | What the app printed before dying |
| `docker inspect order` | Environment variables, mounts, network, `State.OOMKilled` |
| `docker exec -it order sh` | Look at files, try network calls from inside (if the image has a shell) |
| `docker stats` | CPU and RAM in use against the limit |

Exit code **137** = killed by SIGKILL (usually over the memory limit), **143** = received SIGTERM and exited.

## 4. How do you clean up safely?

```bash
docker system df            # what is using the disk
docker image prune          # remove "dangling" (untagged) images
docker system prune         # + stopped containers, unused networks, build cache
docker volume prune         # only unused anonymous volumes; -a also removes named ones
```

## Follow-up questions

- **`docker stop` vs `docker kill`?** `stop` sends SIGTERM and waits; `kill` sends SIGKILL at once, so the app cannot clean up.
- **How do you debug a distroless image with no shell?** `docker debug` (Docker Desktop), or a tools container sharing its network/PID: `docker run -it --network container:order --pid container:order nicolaka/netshoot`.
- **Trap:** "`docker system prune -a --volumes` to clean everything." It also deletes the volumes holding your local database data.

::::deep[docker compose: the companion commands]
```bash
docker compose up -d                 # create and start every service in compose.yaml
docker compose ps                    # status of each service
docker compose logs -f order         # logs of one service
docker compose exec db psql -U app   # run a command in a running container
docker compose up -d --build order   # rebuild and replace only the order service
docker compose down                  # stop and remove containers, networks; keep volumes
```

The command is `docker compose` (the Compose v2 plugin), no longer the hyphenated `docker-compose`: the Python v1 version has been unsupported since 2023.
::::
