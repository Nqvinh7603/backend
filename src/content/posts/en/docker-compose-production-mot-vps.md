---
status: hidden
title: "Docker Compose in production on a single VPS"
description: "Take a compose file from a dev laptop to production on one VPS: restart policies, healthchecks with depends_on, RAM and CPU limits, pinned image tags, log limits, secrets outside Git, ports open only to Nginx, and why `docker compose up -d` still causes a few seconds of downtime."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [docker-compose, docker, deployment, linux]
---

:::summary
```mermaid
flowchart TD
  U["Users"] --> N["Nginx or Caddy :443"]
  N -->|"127.0.0.1:8080"| A["app: SHA tag, mem 1g"]
  A -->|"waits for healthy"| D["db: volume, no port"]
  A --> L["logs: max-size 10m"]
```

- **`restart: unless-stopped`**: containers come back after a crash and after a server reboot.
- **`healthcheck` + `depends_on: condition: service_healthy`**: the app starts only once the DB really accepts connections.
- **Resource limits** (`mem_limit` or `deploy.resources.limits`) stop one container from eating the whole machine's RAM.
- **Pin image tags** to the commit SHA, never `latest`; **cap logs** with `max-size`.
- Bind app ports to **`127.0.0.1`**, only Nginx/Caddy faces the outside; `up -d` recreates containers, so expect **a few seconds of downtime**.

**Read on if:** production runs the very compose file you use on your dev machine.
:::

## 1. The problem

A 4 GB VPS runs the app, Postgres and Redis with Compose. One night the app leaks memory up to 3.8 GB and the kernel kills Postgres. By morning the disk is at 0% free because Docker's JSON logs grew to 18 GB.

## 2. Key idea

A dev compose file is like a lab blueprint; production also needs circuit breakers, fire extinguishers and locks. Five things to add:

| Problem | Add | Without it |
| --- | --- | --- |
| container dies, server reboots | `restart: unless-stopped` | the app stays down until someone SSHes in |
| app starts before the DB is ready | `healthcheck` + `condition: service_healthy` | connection errors at startup |
| one container eats all RAM | `mem_limit` / `deploy.resources.limits` | the kernel OOM killer hits the DB |
| no idea which version runs | tag images with the commit SHA | `latest` changes silently, blind rollback |
| logs fill the disk | `logging` `max-size`, `max-file` | disk at 100%, DB stops writing |

### 2.1 Where do secrets and ports go?

- Secrets live in a `.env` file on the server (`chmod 600`), **never committed**; Compose reads the `.env` next to the compose file.
- Write the app port as `127.0.0.1:8080:8080`: only Nginx on the same machine can call it. `8080:8080` opens it on every address, and Docker adds its own iptables rules, so it **bypasses ufw**.
- The DB needs no `ports:`; the app calls `db:5432` over the Compose network.

### 2.2 Is Compose a fit?

| Use when | Don't use when |
| --- | --- |
| one machine, a few services, a small team | you need several machines and automatic replacement |
| a few seconds of deploy downtime is fine, or you do blue-green | you need autoscaling under load |
| you want dev and production to look alike | you already run ECS or Kubernetes |

### 2.3 What breaks in production?

- **The app hangs but never restarts**: `restart:` reacts only when the process exits. A container marked `unhealthy` keeps running; Compose does not restart on a failed healthcheck. Make the app exit on fatal errors (`-XX:+ExitOnOutOfMemoryError`) and alert from an outside uptime check.
- **The app restarts every few minutes with exit 137**: `mem_limit: 1g`, but the heap is sized for the whole machine. Set `-XX:MaxRAMPercentage=75` so the JVM sizes itself from the container limit.
- **Nothing comes back after a reboot**: restart policies need the Docker daemon to start on boot (`systemctl enable docker`).

## 3. A production compose file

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
    image: postgres:18.1
    restart: unless-stopped
    environment: { POSTGRES_USER: shop, POSTGRES_PASSWORD: "${DB_PASSWORD}" }   # DB_PASSWORD in .env
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U shop"], interval: 5s, retries: 10 }
volumes:
  pgdata:
# put APP_TAG=3f9c2ab in .env, then: docker compose pull app && docker compose up -d   -> recreates only app
```

`docker compose config` prints the merged file with variables filled in; check it before running. Other platforms: Podman has `podman compose`; for several machines use ECS or Kubernetes.

## 4. Working with AI

**Delegate to AI:** turning a dev compose file into a production one, adding healthchecks and log limits.

**Check yourself:**

- [ ] No `latest` tag or untagged image is left.
- [ ] Every service has `restart`; the DB has a `healthcheck` and the app uses `condition: service_healthy`.
- [ ] No `ports:` entry lacks `127.0.0.1`, except Nginx/Caddy.
- [ ] `.env` is in `.gitignore`; `docker compose config` runs without errors.
- [ ] Log and RAM limits are set; the total RAM limits fit the machine.

## 5. Exercises

### Exercise 1: Read the incident

After every deploy with `docker compose pull && docker compose up -d`, users see 502 errors for about 20 seconds. The AI suggests: "add `restart: always` to the app". Is that right?

::::deep[Solution to Exercise 1]
- No. `up -d` **stops the old container before creating the new one**; the 20 seconds are Spring Boot starting up, Nginx has nobody to call and returns 502. `restart` has nothing to do with it.
- To shrink it: faster startup; Nginx retries (`proxy_next_upstream`) only hide a few seconds.
- To remove it: **blue-green**, run the new version on another port, wait until healthy, switch the Nginx upstream, then stop the old one.
::::

## Summary

- `restart: unless-stopped` for every service.
- `healthcheck` + `condition: service_healthy` instead of plain `depends_on`.
- Cap RAM and logs; pin tags to the SHA.
- Bind `127.0.0.1`, keep secrets in `.env` outside Git.
- `up -d` has downtime; for zero seconds use blue-green.

Further reading: [Deploy Spring Boot to a Linux VPS: systemd, Nginx HTTPS and blue-green rollback](/en/posts/deploy-spring-boot-vps-systemd-nginx).

## Useful phrases for interviews

- "Every service has restart unless-stopped."
- "The app waits until the database health check passes."
- "A memory limit stops one container from starving the host."
- "We pin images to the commit SHA, never latest."
- "Docker log rotation keeps three files of ten megabytes."

---

Self-compiled notes from official documentation and hands-on practice.
