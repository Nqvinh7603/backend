---
title: "What is a Docker network? How do containers reach each other by name, and which network types exist?"
level: junior
access: free
order: 250
subtopic: docker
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
---

## Short answer

Every container has **its own network namespace**; containers on **the same network** call each other directly, and on a **user-defined network** they can call **by name** thanks to Docker's internal DNS. Common drivers: **bridge** (one host), **host**, **none**, **overlay** (many hosts).

```mermaid
flowchart TD
  N["docker network create shop"] --> A["Container app"]
  N --> D["Container db"]
  A -->|"db:5432"| S["Internal DNS 127.0.0.11"]
  S -->|"returns db IP"| D
  A -->|"localhost"| A2["The app container itself"]
```

**3 points to say:**

1. The **default bridge** only allows calls by IP; a **user-defined bridge** has **name-based DNS** and isolates by network.
2. **`localhost` inside a container is the container itself**, not the host; containers on one network use the **original port**, no `-p` needed.
3. **host** uses the machine's network directly, **none** has no network, **overlay** spans hosts; Kubernetes uses **CNI**, not Docker networks.

## 1. Why does calling `db:5432` work sometimes and not others?

| | Default bridge (`bridge`) | User-defined bridge |
|---|---|---|
| Reach each other by name | **No**, only by IP | **Yes**, embedded DNS at `127.0.0.11` |
| Isolation | Every container without a network lands on it | Only containers attached to it |
| Attach/detach while running | Recreate the container | `docker network connect/disconnect` |

```bash
docker network create shop
docker run -d --name db --network shop -e POSTGRES_PASSWORD=dev postgres:18
docker run -d --name order --network shop \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://db:5432/postgres shop/order:1.4.0
```

Docker Compose creates a dedicated network per project, which is why calling by service name just works in compose.

## 2. How do the drivers differ?

- **bridge**: a private network on one host, NAT to the outside; needs `-p` for outside callers.
- **host**: the container shares the host's network, no port isolation, no `-p` needed; the best network performance. Full behaviour only on Linux.
- **none**: loopback only, for data-processing jobs that must not reach the network.
- **overlay**: connects containers across hosts (Docker Swarm). On Kubernetes the network comes from a CNI plugin, not Docker networks.
- **macvlan / ipvlan**: the container gets a real IP on the LAN, for legacy systems that need to see each machine.

## 3. Where does `localhost` go inside a container?

**To that container itself**, not the host. To reach a service on the host:

- Docker Desktop: `host.docker.internal`.
- Linux: add `--add-host=host.docker.internal:host-gateway`.

## Follow-up questions

- **Can two containers on different networks talk?** No, unless you attach one of them to both networks; that is how you separate a frontend tier from the database.
- **The container name does not resolve even on the same network?** Check the real name with `docker ps`; DNS only resolves names you set and aliases, not the random names Docker generates.
- **Trap:** "Containers need `-p` to talk to each other." `-p` is only for callers outside the host; containers on the same network use the original port.

::::deep[Debugging networking between two containers]
```bash
docker network inspect shop            # who is attached, with which IP
docker exec -it order getent hosts db  # which IP the name db resolves to
docker run --rm -it --network shop nicolaka/netshoot \
  sh -c "nc -zv db 5432; dig db"       # test the port and DNS from the same network
```

A common failure: the app in the `db` container listens only on `127.0.0.1` instead of `0.0.0.0`, so other containers can't connect even though DNS is right. Check with `ss -ltn` inside the container.
::::
