---
status: hidden
title: "How does a Docker image differ from a container, and how do registries, tags and push/pull work?"
level: junior
access: pro
order: 320
subtopic: docker
tags: [docker, image, container, registry]
posts: [docker-cho-spring-boot]
related: [container-vs-virtual-machine, dockerfile-spring-boot-best-practices, ci-cd-pipeline-stages-spring-boot]
quiz:
  question: "You `docker exec` into a container and edit a config file. Then you run a new container from the same image. What does the file look like in the new container?"
  options:
    - "It has the edit, because containers write straight into the image"
    - "It has the edit, as long as the old container is still running"
    - "It is the original: the change lives only in the old container's writable layer"
    - "The new container fails to start because the image digest changed"
  answer: 2
  why: "An image is read-only; each container has its own writable layer, so edits inside a container do not change the image. For a lasting change, edit the Dockerfile and rebuild."
  wrong:
    - "An image is read-only; a container writes to its own layer, so the image never changes."
    - "Two containers never share a writable layer, whether the old one is still running or not."
    - "Editing a file in a container does not touch the image, so the digest is unchanged and the new container starts fine."
---

## Short answer

An **image** is a **read-only template** made of layers; a **container** is **one run** of an image, with an extra **temporary writable layer**. A **registry** (Docker Hub, GHCR, ECR) stores and shares images, like GitHub for code.

```mermaid
flowchart TD
  D["Dockerfile"] -->|"docker build"| I["Read-only image<br/>many layers"]
  I -->|"docker push"| R["Registry"]
  R -->|"docker pull"| I2["Image on another host"]
  I2 -->|"docker run"| C1["Container 1 + writable layer"]
  I2 -->|"docker run"| C2["Container 2 + writable layer"]
```


**3 points to say:**

1. One image, many containers.
2. Editing a container doesn't change the image.
3. Tags can change; digests can't.

## 1. How do images and containers differ?

Like the IntelliJ installer and an open IntelliJ: one installer opens many windows, and closing a window doesn't harm the installer.

| | Image | Container |
|---|---|---|
| Nature | static, read-only template | running process + writable layer |
| Created by | `docker build`, `docker pull` | `docker run <image>` |
| Deleted by | `docker rmi` | `docker rm` |

Editing a file in a container only changes that container's writable layer; a new container from the same image sees the original file. For a lasting change, edit the Dockerfile and rebuild.

## 2. What's in an image name?

```text
ghcr.io/shop/order-service:1.4.0
└registry┘ └repository──────┘ └tag┘
```

- No registry means Docker Hub by default.
- **Tags can change**: `1.4` today and next week can be two different images.
- A **digest** (`@sha256:…`) is computed from content and **never changes**.

## 3. How do you push to a registry?

```bash
docker login ghcr.io
docker build -t ghcr.io/shop/order-service:1.4.0 .
docker push ghcr.io/shop/order-service:1.4.0
```

## Follow-up questions

- **Is data inside a container kept?** No; deleting the container loses its writable layer. Data to keep goes in a **volume**.
- **Why avoid the `latest` tag?** You can't tell which version runs, and rollback is hard; production uses specific versions or digests.
- **Built on an Apple-silicon Mac, `exec format error` on the server?** Wrong CPU architecture (arm64 versus amd64); build with `docker buildx build --platform linux/amd64`.
- **Trap:** "Editing a file in a running container edits the image." The image and other containers stay unchanged.
