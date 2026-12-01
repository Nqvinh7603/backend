---
title: "What is Docker Compose for, and how do you write a compose file for Spring Boot + PostgreSQL + Redis?"
level: junior
access: free
order: 280
subtopic: docker
tags: [docker, docker-compose, local-dev]
posts: [docker-cho-spring-boot, test-spring-boot-slice-va-testcontainers]
related: [docker-image-container-registry, container-vs-virtual-machine, kubernetes-pod-deployment-service]
quiz:
  question: "In compose, service `app` has `depends_on: [db]` but still fails to connect to the DB on startup. Why, and how do you fix it?"
  options:
    - "`depends_on` is ignored if the services are on different networks; add a shared one"
    - "`depends_on` only orders startup; add a healthcheck and `service_healthy`"
    - "Compose starts everything in parallel regardless of `depends_on`; start each by hand"
    - "The app must call the DB at `localhost:5432` instead of the service name `db`"
  answer: 1
  why: "`depends_on` only ensures the db container is started first, not that Postgres is ready for connections; add a healthcheck to db and `condition: service_healthy`. `localhost` inside a container is the app itself, not db."
---

## Short answer

**Docker Compose** describes **several containers running together** (app, DB, cache) in **one YAML file** and starts or stops the whole set with `docker compose up` / `down`. It fits **dev, integration tests and small single-host systems**; for many hosts, self-healing and autoscaling, move to Kubernetes.

```mermaid
flowchart TD
  F["compose.yaml"] -->|"docker compose up"| N["Project network"]
  N --> A["app"]
  N --> D["db:5432"]
  A -->|"calls by service name"| D
  D --> V["Volume keeps data"]
```

**3 points to say:**

1. One YAML file, one command; Compose creates a **private network** so services **call each other by name** (`db:5432`).
2. **`depends_on`** only orders startup; to really wait for the DB you need a **healthcheck** + `condition: service_healthy`.
3. Use it for **dev, tests, small single-host systems**; many hosts, self-healing, autoscaling → **Kubernetes**.

## 1. What does a minimal compose file look like?

```yaml
services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
      SPRING_DATA_REDIS_HOST: redis
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:18
    environment: { POSTGRES_DB: shop, POSTGRES_PASSWORD: dev }
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 5s, retries: 10 }
  redis:
    image: redis:8
volumes:
  pgdata:
```

## 2. What does `depends_on` guarantee?

- The short form only guarantees **start order**; it doesn't wait for the DB to **accept connections**.
- To really wait: `condition: service_healthy` with a `healthcheck` on the other service.
- The application should still **retry connecting** at startup; production has no `depends_on`.

## 3. Everyday commands?

```bash
docker compose up -d --build     # rebuild and run in the background
docker compose logs -f app       # follow one service's logs
docker compose exec db psql -U postgres
docker compose down              # stop, keep volumes
docker compose down -v           # stop and delete volumes too (data lost)
```

## 4. When not to use Compose?

- Running on **several machines**, needing dead containers replaced elsewhere, autoscaling, zero-downtime rolling updates.
- Needing serious secret management, RBAC, network policies.
- One machine, few services, a few seconds of disruption per deploy acceptable: Compose is still a **simple, reasonable** choice.

## Follow-up questions

- **Bind mount vs named volume?** A bind mount attaches a host directory (code edits show up immediately); a named volume is managed by Docker and suits DB data.
- **Can Spring Boot use Compose directly?** The `spring-boot-docker-compose` module runs `compose.yaml` when the app starts in dev and wires up the connections; for tests use **Testcontainers**.
- **Trap:** "The `version: '3.8'` line at the top is required." Current Compose ignores it with a warning; the command is `docker compose` (v2), and the v1 `docker-compose` is no longer supported.

::::deep[Why PostgreSQL 18 data "disappears" after recreating the container]
From the `postgres:18` image on, the default data directory became `/var/lib/postgresql/18/docker` and the image's declared volume is `/var/lib/postgresql`. An old compose file that still mounts `/var/lib/postgresql/data` ends up writing the real data into an **anonymous volume**, so `down` then `up` loses it. Mount `/var/lib/postgresql` as in the example above, or set `PGDATA` explicitly. A major upgrade (17 → 18) still needs `pg_upgrade` or dump/restore, not just a new tag.
::::
