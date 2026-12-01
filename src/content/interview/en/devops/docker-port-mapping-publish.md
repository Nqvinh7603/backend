---
title: "What is port mapping in Docker? How do -p, EXPOSE and -P differ?"
level: junior
access: free
order: 260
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
---

## Short answer

**Port mapping** `-p 8080:80` forwards traffic on **host port 8080** to **container port 80**; the order is always **`host:container`**. `EXPOSE` in a Dockerfile is **only documentation**; it opens nothing.

```mermaid
flowchart TD
  U["Client outside the host"] -->|"host-ip:8080"| H["Host, port 8080"]
  H -->|"-p 8080:80"| C["Container, port 80"]
  C --> A["App must listen on 0.0.0.0"]
  O["Container on same network"] -->|"calls port 80 directly"| C
```

**3 points to say:**

1. **`-p host:container`**, binding **all host IPs** by default; `-P` publishes `EXPOSE`d ports to **random host ports**.
2. Published but unreachable: usually the app listens on **`127.0.0.1`** instead of **`0.0.0.0`** inside the container.
3. Don't publish a DB on all IPs (use `127.0.0.1:5432:5432`): **ufw does not block** Docker-published ports.

## 1. What forms does `-p` take?

```bash
docker run -p 8080:8080 app             # every host IP (0.0.0.0 and ::) → container 8080
docker run -p 127.0.0.1:8080:8080 app   # only the host itself can call it
docker run -p 9000:8080 app             # host 9000 → container 8080
docker run -p 8080 app                  # host picks a random port; see docker port
docker run -p 5000:5000/udp app         # UDP
```

## 2. Why can't you reach it even after publishing?

- **The app listens only on `127.0.0.1` inside the container**: traffic arriving from outside the namespace is refused. Make it listen on `0.0.0.0` (Spring Boot does by default; Node/Python dev servers often don't).
- **Reversed order**: `-p 80:8080` with the app on 8080 means host 80 → container 8080; written the other way round it goes nowhere.
- **The host port is taken**: the "port is already allocated" error.
- Check with `docker port <container>` and `curl localhost:8080` on the host itself.

## 3. What are the risks of publishing a port?

- By default it binds **every address** of the host: a database run with `-p 5432:5432` on a VPS is **open to the Internet**.
- Docker writes its own iptables rules, and traffic to a published port is **routed before ufw's rules apply**; blocking with ufw has no effect.
- The right way: publish only what must be public (the reverse proxy on 80/443); DB and Redis use an **internal network**, or `127.0.0.1:5432:5432` if only the host needs access.

## 4. When is port mapping unnecessary?

| Situation | How to call |
|---|---|
| Container to container on the same network | `db:5432`, original port, no `-p` |
| A caller outside the host | Needs `-p` (or `--network host`) |
| On Kubernetes | No `-p`; use a Service, Ingress/Gateway |

## Follow-up questions

- **What about `--network host`?** No NAT, no `-p` needed, but no port isolation; two containers on the same port collide.
- **How is it written in Compose?** `ports: ["127.0.0.1:5432:5432"]`; keep the quotes because YAML can misread the `xx:yy` form.
- **Trap:** "With `EXPOSE 8080` it is reachable from outside." Without `-p` nothing is opened.

::::deep[A safe default for the whole machine]
On a dev machine or a single-user VPS you can change the default bind address so that forgetting `127.0.0.1` doesn't open anything:

```json
{ "ip": "127.0.0.1" }
```

Put it in `/etc/docker/daemon.json` and restart Docker: ports published on the default bridge then bind only to loopback. For user-defined networks use the `com.docker.network.bridge.host_binding_ipv4` option. To filter traffic to containers with iptables, add rules to the `DOCKER-USER` chain, which Docker reserves for users.

Since Docker Engine 28.0, ports published to `127.0.0.1` can no longer be reached by other machines on the same L2 network; older versions had that hole.
::::
