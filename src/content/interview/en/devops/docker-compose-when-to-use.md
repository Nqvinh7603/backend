---
status: hidden
title: "What is Docker Compose for, and how do you write a compose file for Spring Boot + PostgreSQL + Redis?"
level: junior
access: pro
order: 390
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
  wrong:
    - "`depends_on` has nothing to do with networks. By default all services in one compose file already share a network."
    - "Compose does follow `depends_on`: the `db` container starts before `app`. It just does not wait for Postgres to be ready."
    - "`localhost` inside a container is the `app` container itself. The DB must be reached by its service name `db`."
---

## Short answer

Docker Compose declares the app, DB and cache in one YAML file and starts them all with `docker compose up`. It fits dev machines, testing and small systems on one server. Once you need several machines, use Kubernetes.

```mermaid
flowchart TD
  F["compose.yaml"] -->|"docker compose up"| N["Project network"]
  N --> A["app"]
  N --> D["db:5432"]
  A -->|"calls by service name"| D
  D --> V["Volume keeps data"]
```

**3 points to say:**

1. Services call each other by name.
2. `depends_on` is only start order.
3. Many machines means Kubernetes.

## 1. A compose file for Spring Boot, PostgreSQL and Redis

Without Compose, a new teammate has to install the right Postgres and Redis versions and ask around for the dev password. With this file at the root of the repo, `docker compose up` is enough:

```yaml
services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
      SPRING_DATASOURCE_USERNAME: postgres
      SPRING_DATASOURCE_PASSWORD: dev
      SPRING_DATA_REDIS_HOST: redis
    depends_on:
      db: { condition: service_healthy }
      redis: { condition: service_started }
  db:
    image: postgres:18
    environment: { POSTGRES_DB: shop, POSTGRES_PASSWORD: dev }
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -h 127.0.0.1 -U postgres"], interval: 5s, retries: 10 }
  redis:
    image: redis:8
volumes:
  pgdata:
```

Compose creates a network for this group, so `app` reaches `db:5432` and `redis:6379` by service name.

## 2. Wait for Postgres with a healthcheck

With the short form, `depends_on: [db]`, Compose starts the `db` container and then starts `app` right away. Postgres is still initialising, so the app connects and gets `Connection refused`.

That's why the file above gives `db` a `healthcheck` and uses `condition: service_healthy`: `app` waits until `pg_isready` succeeds. The app should still retry its connection, because the DB can restart later on.

## 3. When to move from Compose to Kubernetes

Compose looks after a single machine. If that machine dies, everything on it dies, and there is no autoscaling or rolling deploy. When you need those, move to Kubernetes. For a few services on one VPS, stay with Compose, since it is easier to run.

## Follow-up questions

- **`down` versus `down -v`?** `down` keeps volumes; `down -v` deletes them, losing data.
- **Does Spring Boot use Compose directly?** The `spring-boot-docker-compose` module runs `compose.yaml` when the app starts in dev.
- **Trap:** Carry `localhost:5432` over from your dev setup and the app in the container calls itself and gets refused. Under Compose it has to be `db:5432`.
