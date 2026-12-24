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

**Docker Compose** describes **several containers running together** (app, DB, cache) in **one YAML file**, started and stopped with `docker compose up` / `down`. It fits **dev, testing and small one-machine systems**; for many machines use Kubernetes.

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

## 1. A minimal compose file?

Like a menu for the whole meal: list the dishes, which to cook first, then one command and the kitchen makes them all.

```yaml
services:
  app:
    build: .
    ports: ["8080:8080"]
    environment:
      SPRING_DATASOURCE_URL: jdbc:postgresql://db:5432/shop
    depends_on:
      db: { condition: service_healthy }
  db:
    image: postgres:18
    environment: { POSTGRES_DB: shop, POSTGRES_PASSWORD: dev }
    volumes: ["pgdata:/var/lib/postgresql"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U postgres"], interval: 5s, retries: 10 }
volumes:
  pgdata:
```

Compose creates its own network, so `app` can reach `db:5432`.

## 2. What does `depends_on` guarantee?

- The short form only guarantees the `db` container **starts first**, not that Postgres is **ready for connections**.
- To really wait: add a `healthcheck` to `db` and `condition: service_healthy`.
- The app should still retry connecting at startup.

## 3. When not to use Compose?

When you need **many machines**, automatic replacement of dead containers, autoscaling, zero-downtime deploys. On one machine with few services, Compose is still **simple and sensible**.

## Follow-up questions

- **`down` versus `down -v`?** `down` keeps volumes; `down -v` deletes them, losing data.
- **Does Spring Boot use Compose directly?** The `spring-boot-docker-compose` module runs `compose.yaml` when the app starts in dev.
- **Trap:** "Calling `localhost:5432` inside the container reaches the DB." `localhost` is the app container itself; call `db:5432`.
