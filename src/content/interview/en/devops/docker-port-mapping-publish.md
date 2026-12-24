---
status: hidden
title: "What is port mapping in Docker? How do -p, EXPOSE and -P differ?"
level: junior
access: pro
order: 370
subtopic: docker
tags: [docker, network, port]
posts: [docker-cho-spring-boot]
related: [docker-network-drivers-dns, dockerfile-basics-instructions, nginx-in-front-of-spring-boot]
quiz:
  question: "You run `docker run -p 8080:80 web`; the container is up, but calling `host:8080` from another machine fails. Most common cause?"
  options:
    - "Wrong order: it must be `-p 80:8080`, as container:host"
    - "`EXPOSE 80` is missing from the Dockerfile, so the port is closed"
    - "You must add `-P`, because `-p` only works together with `-P`"
    - "The app inside listens on `127.0.0.1` instead of `0.0.0.0`"
  answer: 3
  why: "The `-p` order is always host:container, and `EXPOSE` is only documentation. Published traffic arrives on the container's network interface, so an app listening only on `127.0.0.1` never receives it."
  wrong:
    - "`-p` is always `host:container`, so `8080:80` is already right."
    - "`EXPOSE` is only a note; `-p` publishes a port even when the Dockerfile has no `EXPOSE`."
    - "`-p` works on its own. `-P` is a different flag: it publishes every port listed by `EXPOSE` on a random host port."
---

## Short answer

`-p 8080:80` sends traffic on **the host's port 8080** to **the container's port 80**; the order is always **`host:container`**. `EXPOSE` in a Dockerfile is **only a note**; it opens nothing.

```mermaid
flowchart TD
  U["Client outside the host"] -->|"host-ip:8080"| H["Host, port 8080"]
  H -->|"-p 8080:80"| C["Container, port 80"]
  C --> A["App must listen on 0.0.0.0"]
  O["Container on same network"] -->|"calls port 80 directly"| C
```


**3 points to say:**

1. The order is always `host:container`.
2. The app must listen on `0.0.0.0`.
3. Don't publish DB ports on every IP.

## 1. Ways to write `-p`?

Like a hotel switchboard: dial extension 8080 (host) and you're connected to room 80 (container).

```bash
docker run -p 8080:8080 app             # every host IP → container 8080
docker run -p 127.0.0.1:8080:8080 app   # only the host itself can call
docker run -p 9000:8080 app             # host 9000 → container 8080
```

## 2. Published but still unreachable?

- **The app listens only on `127.0.0.1` inside the container**: outside traffic is refused. Make it listen on `0.0.0.0` (Spring Boot does by default).
- **Reversed order**: the app listens on 8080 but you wrote `-p 8080:80`, so traffic goes nowhere.
- **Host port already taken**: "port is already allocated".

## 3. What's risky about publishing ports?

- By default it binds **every host address**: a DB run with `-p 5432:5432` on a VPS is **open to the Internet**.
- Docker writes its own firewall rules, so **ufw can't block** published ports; to filter them, add rules to the `DOCKER-USER` chain.
- Publish only what must be public (a reverse proxy on 80/443); keep DBs on an internal network, or use `127.0.0.1:5432:5432`.

## Follow-up questions

- **Do containers need `-p` to call each other?** No; on the same network call `db:5432` on the original port.
- **On Kubernetes?** No `-p`; use Services and Ingress.
- **What does capital `-P` do?** It publishes every `EXPOSE`d port on a random host port; list them with `docker port`. Fine for a quick test, not for production.
- **Trap:** "`EXPOSE 8080` makes it reachable from outside." Without `-p`, nothing is opened.
