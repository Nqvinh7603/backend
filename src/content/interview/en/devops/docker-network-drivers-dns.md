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

Containers on the same network can call each other directly. On a user-created network they can use names, thanks to Docker's internal DNS. The usual driver is bridge.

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

## 1. `UnknownHostException: db` on the default bridge

A Spring Boot app logs this when both containers were started by `docker run` without `--network`. They share the default bridge, where containers reach each other only by IP, and that IP can change when a container restarts. Create a network and attach both:

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=dev postgres:19
docker run -d --name order --network shop \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/postgres shop/order:1.4.0
```

Now Docker's DNS turns `db` into an IP. Containers that aren't attached to `shop` can't reach these two, so a separate network also isolates them better. Docker Compose creates a network like this for you, which is why service names work there.

## 2. Choosing between bridge, host, none and overlay

For a web app on one machine, use bridge and open ports to the outside with `-p`. The other drivers cover special needs:

- `host`: uses the machine's network directly, no `-p` needed, port clashes are likely.
- `none`: no external network, fine for a job that only processes files.
- `overlay`: connects containers across machines in Docker Swarm. Kubernetes uses its own network plugins (CNI).

## 3. `localhost` in a container is that container

An app calling `localhost:5432` looks for Postgres inside its own container and gets `Connection refused`. To call a service running on the host, use `host.docker.internal`. Docker Desktop has that name built in; on Linux you must add `--add-host=host.docker.internal:host-gateway`.

## Follow-up questions

- **Can containers on two different networks call each other?** No, unless one is attached to both.
- **DNS resolves but the connection fails?** The target app may listen only on `127.0.0.1` instead of `0.0.0.0`.
- **Trap:** Adding `-p 5432:5432` so the app can reach the DB. Inside one network it isn't needed, and it opens the DB port to the outside.
