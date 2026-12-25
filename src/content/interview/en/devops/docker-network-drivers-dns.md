---
status: hidden
title: "What is a Docker network? How do containers reach each other by name, and which network types exist?"
level: junior
access: pro
order: 360
subtopic: docker
tier: extended
tags: [docker, network, dns]
posts: [docker-cho-spring-boot]
related: [docker-port-mapping-publish, docker-compose-when-to-use, container-vs-virtual-machine]
quiz:
  question: "Containers `app` and `db` run on Docker's default bridge. When `app` calls `db:5432`, the name does not resolve. How do you fix it?"
  options:
    - "Create a user-defined network for both; it has DNS by name"
    - "Publish `-p 5432:5432` on db and call `localhost:5432` from app"
    - "Add `EXPOSE 5432` to db's Dockerfile to register the name"
    - "Move db to the `none` network so it only takes internal connections"
  answer: 0
  why: "The default bridge only lets containers reach each other by IP; a user-defined network has internal DNS that resolves container names. `localhost` inside the app container is the app itself, not the host or db."
  wrong:
    - "`localhost` inside the `app` container is `app` itself, not the host or `db`."
    - "`EXPOSE` is only a note about the port in the image; it creates no DNS entry and opens nothing."
    - "The `none` network removes all networking from the container, so `app` cannot reach `db` at all."
---

## Short answer

Containers on **the same network** talk directly, and on a **user-created network** they can call each other **by name** through Docker's internal DNS. Common drivers: **bridge** (one machine), **host**, **none**, **overlay** (many machines).

```mermaid
flowchart TD
  N["docker network create shop"] --> A["Container app"]
  N --> D["Container db"]
  A -->|"db:5432"| S["Internal DNS 127.0.0.11"]
  S -->|"returns db IP"| D
  A -->|"localhost"| A2["The app container itself"]
```



**3 points to say:**

1. The default bridge can't resolve names.
2. `localhost` in a container is itself.
3. Same network needs no `-p`.

## 1. Why does `db:5432` sometimes fail?

Like an office phone system: only departments with a directory (user-created network) can call by name; the shared line without a directory needs numbers (IPs).

| | Default bridge | User-created bridge |
|---|---|---|
| Call by name | no, IP only | yes |
| Isolation | every container shares it | only attached containers |

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=dev postgres:18
docker run -d --name order --network shop \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/postgres shop/order:1.4.0
```

Docker Compose creates its own network, so service names work inside compose.

## 2. How do the drivers differ?

- **bridge**: a private network on one machine; `-p` lets outsiders reach in.
- **host**: shares the machine's network, no `-p` needed.
- **none**: no network.
- **overlay**: connects containers across machines. Kubernetes uses its own network plugins (CNI).

## 3. Where does `localhost` go inside a container?

To **that container itself**, not the host. To reach a service on the host, use `host.docker.internal`: built into Docker Desktop, while on Linux you must add `--add-host=host.docker.internal:host-gateway`.

## Follow-up questions

- **Can containers on two different networks talk?** No, unless one is attached to both.
- **DNS resolves but the connection fails?** The app inside may listen only on `127.0.0.1` instead of `0.0.0.0`.
- **Trap:** "Containers need `-p` to talk to each other." `-p` is only for callers outside the machine.
