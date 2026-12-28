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

Add these to a dev Compose file: automatic restarts, a healthcheck, RAM/CPU caps and log caps. Pin the image tag to a version so you can go back to the previous release.

```mermaid
flowchart TD
  P["Fixed tag: app:1.4.2"] --> U["docker compose up -d"]
  U --> H["healthcheck: healthy?"]
  U -->|"process exits"| R["restart: unless-stopped"]
  H --> L["mem_limit, log max-size"]
```

**3 points to say:**

1. No `latest` in production.
2. A healthcheck only labels; it never restarts.
3. `up -d` replacing a container causes a short gap.

## 1. Lines to add to `compose.yaml`

The VPS reboots after a kernel update and the app doesn't come back, because the Compose file has no restart policy. For production, add:

- `restart: unless-stopped`, to run again after a crash or a reboot.
- `healthcheck` on the DB, plus `depends_on` with `condition: service_healthy` on the app, so the app waits until the DB accepts connections.
- `mem_limit: 1g` and `cpus: 1.0`, so one leaking service can't take the machine down.
- `logging` with `max-size: 10m` and `max-file: 3`, so logs don't fill the disk.
- `ports: ["127.0.0.1:8080:8080"]`, so only Nginx on the same machine can call the app.

## 2. Pin the image tag so you can roll back

If a release is broken and the file says `app:latest`, you can't tell which tag came before, because `latest` already points to the broken build. Use a version or git SHA: CI writes `APP_TAG=1.4.2` into `.env`, the Compose file has `image: app:${APP_TAG}`. A rollback is changing the tag back and running `docker compose up -d`.

A tag can still be overwritten in the registry; the digest `@sha256:...` fixes the exact image.

## 3. `docker compose up -d` drops requests for a few seconds

Compose stops the old container before starting the new one. A Java app takes seconds to tens of seconds to start, and Nginx returns 502 meanwhile. To avoid the gap, run blue-green behind Nginx.

## Follow-up questions

- **Where do secrets go?** A `.env` file with mode 600, not in Git; or Compose `secrets:`.
- **How do you check the file before running?** `docker compose config` prints the final config and reports syntax errors. It prints secrets too, so keep it out of CI logs.
- **Trap:** Waiting for the healthcheck to rescue a hung container. Docker only marks it `unhealthy`, and `restart:` acts only when the process exits, so you need an alert or a watcher.
