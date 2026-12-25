---
status: hidden
title: "Docker Compose in production: how do you set restart policies, healthchecks, resource limits and pinned image tags?"
level: mid
access: pro
order: 420
subtopic: docker
tier: extended
tags: [docker-compose, docker, deployment, production]
posts: [docker-compose-production-mot-vps]
related: [docker-compose-when-to-use, docker-non-root-healthcheck, vps-docker-compose-blue-green-rollback]
quiz:
  question: "Production Compose uses `image: myapp:latest`. The new release is broken and you need the previous one. What is the problem?"
  options:
    - "None: `docker compose down` then `up` returns to the previous release"
    - "Compose keeps image history, so run `docker compose rollback`"
    - "`latest` now points to the broken build; nobody knows the previous tag"
    - "Clearing the Docker cache makes it pull the old image again"
  answer: 2
  why: "`latest` is a moving label: each release overwrites it. Pin a version or git SHA and rollback is changing the tag and running `up -d`. Compose has no rollback command."
  wrong:
    - "`up` runs `myapp:latest` again, and `latest` is now the broken build."
    - "Compose has no `rollback` command and keeps no record of what ran before."
    - "Pulling `latest` again gets the broken build; clearing local images may even delete the only old copy."
---

## Short answer

A dev Compose file is not enough for production. Add: **automatic restarts**, a real **healthcheck**, **RAM/CPU caps**, **log caps**, and **pinned image tags** so you know what is running and can go back.

```mermaid
flowchart TD
  P["Fixed tag: app:1.4.2"] --> U["docker compose up -d"]
  U --> H["healthcheck: healthy?"]
  H -->|"dies"| R["restart: unless-stopped"]
  H --> L["mem_limit, log max-size"]
```

**3 points to say:**

1. No `latest` in production.
2. A healthcheck only labels; it never restarts.
3. `up -d` replacing a container causes a short gap.

## 1. How is it different from the dev file?

Like a car for a long trip: same car, but now it needs a spare tyre and a fuel gauge.

- **`restart: unless-stopped`**: restarts after a crash or a reboot.
- **`healthcheck`** + `depends_on: condition: service_healthy`: the app waits until the DB really accepts connections.
- **`mem_limit: 1g`, `cpus: 1.0`**: one leaking service cannot take the whole box down.
- **`logging`** with `max-size: 10m`, `max-file: 3`.
- **`ports: ["127.0.0.1:8080:8080"]`**: only Nginx can reach the app.

## 2. How do you pin image tags?

| Style | Rollback |
| --- | --- |
| `app:latest` | nobody knows the previous one |
| `app:1.4.2` or `app:<git-sha>` | change the tag, `up -d` |
| add `@sha256:...` | exact to the byte |

CI writes the tag into `.env` (`APP_TAG=1.4.2`); the Compose file uses `image: app:${APP_TAG}`.

## 3. Does a deploy drop requests?

Yes. `docker compose pull && docker compose up -d` **stops the old container before starting the new one**: a few seconds, or tens of seconds for a Java app. For zero downtime, run blue-green copies behind Nginx.

## Follow-up questions

- **Where do secrets go?** A `.env` file with mode 600, not in Git; or Compose `secrets:`.
- **Check the file before running?** `docker compose config` prints the final config and reports syntax errors.
- **Trap:** expecting the healthcheck to rescue a hung container. Docker only marks it `unhealthy`; `restart:` acts only when the process exits. You need an alert, or a watcher that restarts it.
