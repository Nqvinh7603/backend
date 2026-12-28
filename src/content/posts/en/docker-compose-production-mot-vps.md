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

The VPS has 4 GB of RAM and runs the app, Postgres and Redis from a compose file copied straight from a dev laptop. One night the app leaks memory and grows to 3.8 GB. The machine runs out, the kernel has to kill a process, and it picks Postgres. In the morning there is a second surprise: the disk has 0% left, because Docker's JSON logs have reached 18 GB.

On a laptop, when something breaks, you are right there to start it again. On a server in the middle of the night nobody is, so the things you used to do by hand have to be in the file.

## The file after the changes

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

That night is prevented by `mem_limit`. When the app leaks up to 1 GB, the app itself is killed and Postgres isn't involved. All the limits together have to be less than the machine's RAM, with some left for the operating system. `logging` keeps at most three 10 MB files per container. Without it, Docker by default keeps writing and never deletes anything.

`restart: unless-stopped` starts the container again when the process exits, and when the machine reboots. The second part is only true if Docker itself starts with the machine; check with `systemctl is-enabled docker`.

A plain `depends_on` only waits for the database container to be started, while Postgres needs a few more seconds before it accepts connections. With `condition: service_healthy`, the app waits until `pg_isready` answers.

The app's image is tagged with the commit. With `latest`, you don't know which version is running, and when you need to go back you don't know where to go.

## Port 8080 is open to the whole internet

On a laptop everybody writes `8080:8080`. On a server that line opens the port on every address, and Docker adds its own iptables rules, which go around ufw. `ufw status` says the port is blocked, yet anyone outside reaches the app directly, with no Nginx and no HTTPS. Put `127.0.0.1:` in front and only the machine itself can call it.

```mermaid
flowchart TD
  U["Users"] --> N["Nginx or Caddy :443"]
  N -->|"127.0.0.1:8080"| A["app: SHA tag, mem 1g"]
  A -->|"waits for healthy"| D["db: volume, no port"]
  A --> L["logs: max-size 10m"]
```

The database needs no `ports` at all. The app calls `db:5432` over Compose's private network, and nothing has to be open to the outside.

Passwords go into a `.env` file next to the compose file, with `chmod 600` and an entry in `.gitignore`. Before you start anything, run `docker compose config` to see the file with its variables filled in. A missing one shows up at once. The command prints passwords too, so don't paste the output into a chat.

## Three things Compose won't do for you

A container marked `unhealthy` keeps running. `restart` only reacts when the process exits, so an app that hangs without dying stays there forever. Add `-XX:+ExitOnOutOfMemoryError` so the JVM quits when the heap is full, and set up an uptime check from outside so you hear about it early.

Compose doesn't know how much RAM a JVM needs either. The 1 GB covers the whole process: heap, metaspace and a stack for each thread. With `-Xmx1g` you will go over it sooner or later, and the container dies with exit 137 and no error in the log. With nothing set, the JVM takes only a quarter of the limit as heap, which is a bit of a waste. I would start with `-XX:MaxRAMPercentage=75` and adjust from the measurements.

The third is deploying without a gap. `up -d` stops the old container before it starts the new one, so there is always a hole. To close it completely, do blue-green yourself, as in [deploying Spring Boot to a VPS](https://steelreed.com/en/posts/deploy-spring-boot-vps-systemd-nginx/).

For one machine, a few services and a small team, I would still choose Compose. When you need several machines, automatic replacement of dead ones or scaling with load, move to ECS or Kubernetes and don't try to patch it with more scripts.

## Exercises

### Exercise 1: 502s after every deploy

After each `docker compose pull && docker compose up -d`, users see 502 errors for about 20 seconds. An AI suggests adding `restart: always` to the app. Is it right?

::::deep[Solution to Exercise 1]
No. The old container has stopped, and in the new one Spring Boot is still starting. For those 20 seconds Nginx has nobody to call, so it returns 502. `restart` has nothing to do with that gap.

A faster startup helps a little. Letting Nginx retry (`proxy_next_upstream`) is only useful when there is another copy to try.

To remove it completely, go blue-green: run the new version on another port, wait until it is healthy, point the Nginx upstream at it, and only then stop the old one.
::::

## Useful phrases for interviews

- "Every service has restart unless-stopped."
- "The app waits until the database health check passes."
- "A memory limit stops one container from starving the host."
- "We pin images to the commit SHA, never latest."
- "Docker log rotation keeps three files of ten megabytes."
