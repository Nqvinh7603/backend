---
title: "How does a Docker image differ from a container, and how do registries, tags and push/pull work?"
level: junior
access: free
order: 220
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
---

## Short answer

An **image** is a **read-only template** made of **layers**; a **container** is **one run** of an image, with an extra **temporary writable layer** and a process. A **registry** (Docker Hub, GHCR, ECR, Harbor) stores and shares images, like GitHub for code.

```mermaid
flowchart TD
  D["Dockerfile"] -->|"docker build"| I["Read-only image<br/>many layers"]
  I -->|"docker push"| R["Registry"]
  R -->|"docker pull"| I2["Image on another host"]
  I2 -->|"docker run"| C1["Container 1 + writable layer"]
  I2 -->|"docker run"| C2["Container 2 + writable layer"]
```

**3 points to say:**

1. **One image, many containers**; editing files in a container only changes **its writable layer**, never the image.
2. Image name = **`registry/repository:tag`**; tags can move, the **digest** `sha256:...` is what is immutable.
3. **Push/pull** through a registry works like `git push`/`git pull`; removing a container (`docker rm`) does not touch the image (`docker rmi`).

## 1. Where do images and containers differ?

| Criterion | Image | Container |
|---|---|---|
| Nature | Static, read-only template | A running process + a writable layer |
| Created with | `docker build`, `docker pull` | `docker run <image>` |
| Count | One | Many from the same image |
| Delete | `docker rmi` | `docker rm` |

Picture it: the image is the IntelliJ **installer**, the container is IntelliJ **running**; three windows open means three containers.

## 2. Everyday commands?

```bash
docker pull postgres:18                     # download the image
docker run -d --name pg -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:18
docker ps -a                                # running and stopped containers
docker logs -f pg                           # follow logs
docker exec -it pg psql -U postgres         # run a command inside
docker stop pg && docker rm pg              # stop, then delete the container
```

## 3. What makes up an image name and tag?

```text
ghcr.io/shop/order-service:1.4.0
└registry┘ └repository──────┘ └tag┘
```

- Without a registry, the default is **Docker Hub**.
- **Tags are mutable**: `1.4` today and next week can be two different images.
- A **digest** (`@sha256:…`) is an **immutable** identifier based on content.

## 4. How do you push to a registry?

```bash
docker login ghcr.io
docker build -t ghcr.io/shop/order-service:1.4.0 .
docker push ghcr.io/shop/order-service:1.4.0
```

Tag with the right registry name at build time, or `docker tag` it again before pushing.

## Follow-up questions

- **Is data inside a container kept?** No: the writable layer goes when the container is deleted. Data you need to keep goes in a **volume**.
- **Why avoid the `latest` tag?** You can't tell which version is running and rollbacks get hard; production should pin a specific version or a digest.
- **Trap:** "Editing a file in a running container edits the image." The change lives only in that container's writable layer; the image and other containers are untouched.

::::deep[Layers, build caching and choosing a registry for production]
Each `COPY` or `RUN` in a Dockerfile creates a layer; identical layers are **shared** between images and **cached** on rebuild, so put rarely changing things (libraries) before frequently changing ones (code). When pulling, Docker downloads only the layers the machine lacks.

Production usually uses a private registry (ECR, GCR/Artifact Registry, GHCR, Harbor) instead of Docker Hub: close to the cluster, with per-team permissions, vulnerability scanning, and no exposure to Docker Hub's **pull rate limits** for unauthenticated clients. Commonly used public images (postgres, redis) should be mirrored into the internal registry.
::::
