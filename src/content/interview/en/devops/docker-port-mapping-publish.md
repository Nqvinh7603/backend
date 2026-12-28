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

`-p 8080:80` forwards traffic from port 8080 on the host to port 80 in the container, always in `host:container` order. `EXPOSE` only notes which port the app listens on. `-P` publishes every `EXPOSE`d port on a random host port.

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

## 1. Publish a container port to the host with `-p`

Spring Boot prints `Tomcat started on port 8080`, yet `localhost:8080` on your machine refuses the connection. That port 8080 is inside the container's own network. The host has no way in until you publish it with `-p`:

```bash
docker run -p 8080:8080 app             # every host IP → container 8080
docker run -p 127.0.0.1:8080:8080 app   # only the host itself can call
docker run -p 9000:8080 app             # host 9000 → container 8080
```

## 2. Why the connection fails even with `-p`

Check which address the app listens on first. Traffic arrives on the container's network interface, so an app bound only to `127.0.0.1` inside never receives it. Bind it to `0.0.0.0`; Spring Boot does so by default, many frontend dev servers don't.

Next, look for a wrong container port: the app listens on 8080 but you typed `-p 8080:80`, so traffic goes to port 80 where nothing listens. The error `port is already allocated` means another container holds the port on the host side.

## 3. Don't publish the database port to the Internet

With `-p 5432:5432` on a VPS, Postgres accepts connections from any address, the Internet included. Turning on ufw doesn't help, because Docker writes its own firewall rules that apply before ufw's. To filter, add rules to the `DOCKER-USER` chain.

It is simpler not to publish the DB at all. An app on the same network reaches it directly, and if you need access from the VPS itself, use `127.0.0.1:5432:5432`. Only the reverse proxy should face outward.

## Follow-up questions

- **Do containers need `-p` to call each other?** No; on the same network call `db:5432` on the original port.
- **On Kubernetes?** No `-p`; use Services and Ingress.
- **When is `-P` useful?** For a quick test; `docker port` shows which port you got. Production needs fixed ports, so skip it there.
- **Trap:** Adding `EXPOSE 8080` to the Dockerfile won't make the app reachable from outside. Without `-p`, no port is open.
