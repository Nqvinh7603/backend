---
status: hidden
title: "Docker Compose in production on a single VPS"
description: "A 4 GB VPS runs the very same compose file as the dev laptop: the app eats the RAM, the kernel kills Postgres, and logs take 18 GB. The lines to add before that file goes to production, and what Compose still won't do for you."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker-compose, docker, deployment, linux]
---

:::summary
A compose file from a dev laptop works on a server until something breaks and nobody is sitting there. Add limits for RAM and logs, automatic restarts, a wait for the database, images pinned to a commit, and ports open only to Nginx. Compose still has a few seconds of downtime on each deploy, and it won't restart a container that hangs.
:::

The VPS has 4 GB of RAM and runs the app, Postgres and Redis from a compose file copied straight from a dev laptop. One night the app leaks memory and grows to 3.8 GB. The machine runs out, the kernel has to kill a process, and it picks Postgres. The next morning the disk is full too, because Docker's JSON logs have reached 18 GB.

## compose.yaml for production: RAM limits, logs, health checks

**Nobody is sitting at the server to start things again, so RAM limits, log limits and restarts have to be declared in the compose file.**

```yaml
services:
  app:
    image: registry.gitlab.com/acme/shop:${APP_TAG}   # APP_TAG=3f9c2ab, not latest
    restart: unless-stopped
    env_file: .env                                    # never committed
    ports: ["127.0.0.1:8080:8080"]                    # only local Nginx can call it
    mem_limit: 1g
    depends_on:
      db: { condition: service_healthy }
    logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }
  db:
    image: postgres:19.0
    restart: unless-stopped
    environment: { POSTGRES_USER: shop, POSTGRES_PASSWORD: "${DB_PASSWORD}" }   # DB_PASSWORD in .env
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U shop"], interval: 5s, retries: 10 }
volumes:
  pgdata:
# put APP_TAG=3f9c2ab in .env, then: docker compose pull app && docker compose up -d   -> recreates only app
```

| Line | What it does | Condition |
| --- | --- | --- |
| `mem_limit` | If the app leaks up to 1 GB, only the app container is killed | All limits together stay below the machine's RAM, with some left for the OS |
| `logging` | Keeps at most three 10 MB files | Add it to other services too, or Docker keeps logs forever |
| `restart: unless-stopped` | Starts again when the process exits or the machine reboots | Docker must start with the machine: `systemctl is-enabled docker` |
| `condition: service_healthy` | The app waits until `pg_isready` answers | Without it, `depends_on` only waits for the container to be started |
| Commit hash as tag | You know what is running and what to roll back to | Don't use `latest` |

## Docker opens port 8080 to the internet even when ufw blocks it

**Writing `8080:8080` opens the port to the internet, because Docker adds its own iptables rules and the traffic never passes ufw's rules.**

`ufw status` still says blocked, yet anyone outside reaches the app directly, with no HTTPS.

```mermaid
flowchart TD
  U["Users"] --> N["Nginx or Caddy :443"]
  N -->|"127.0.0.1:8080"| A["app: SHA tag, mem 1g"]
  A -->|"waits for healthy"| D["db: volume, no port"]
  A --> L["logs: max-size 10m"]
```

- App: write `127.0.0.1:8080:8080`, so only processes on the server itself can call it.
- Database: no `ports` at all. The app calls `db:5432` over Compose's private network.
- Passwords: in a `.env` file next to the compose file, with `chmod 600` and an entry in `.gitignore`.

Before you start anything, run `docker compose config` to see which variables are missing. It prints passwords too, so don't paste the output into a chat.

## Compose won't restart a hung app, size the heap or do blue-green

**Compose suits one machine and a few services, but there are three things it won't do, and you have to handle them yourself.**

| Compose won't | What happens | What to do |
| --- | --- | --- |
| Restart a hung app | An `unhealthy` container keeps running, because `restart` only reacts when the process exits | `-XX:+ExitOnOutOfMemoryError` and an uptime check from outside |
| Size the JVM heap | `-Xmx1g` goes over 1 GB sooner or later, and the container dies with exit 137 and no error in the log | Start with `-XX:MaxRAMPercentage=75`, then measure and adjust |
| Deploy without downtime | `up -d` stops the old container before starting the new one | Do blue-green yourself, as in [deploying Spring Boot to a VPS](https://steelreed.com/en/posts/deploy-spring-boot-vps-systemd-nginx/) |

The 1 GB covers the whole process: heap, metaspace and a stack for each thread. With nothing set, the JVM takes only a quarter as heap.

When you need several machines, automatic replacement of dead ones or scaling with load, move to ECS or Kubernetes.

## Exercises

### Exercise 1: Find the cause of 502 errors after every deploy

After each `docker compose pull && docker compose up -d`, users see 502 errors for about 20 seconds. An AI suggests adding `restart: always` to the app. Is it right?

::::deep[Solution to Exercise 1]
No. The old container has stopped, and in the new one Spring Boot is still starting. For those 20 seconds Nginx can't connect to the app, so it returns 502. `restart` has nothing to do with that gap.

A faster startup helps a little. Letting Nginx retry (`proxy_next_upstream`) is only useful when there is another copy to try.

To remove it completely, go blue-green: run the new version on another port, wait until it is healthy, point the Nginx upstream at it, and only then stop the old one.
::::

## Useful phrases for interviews

- "Every service has restart unless-stopped."
- "The app waits until the database health check passes."
- "A memory limit stops one container from starving the host."
- "We pin images to the commit SHA, never latest."
- "Docker log rotation keeps three files of ten megabytes."
