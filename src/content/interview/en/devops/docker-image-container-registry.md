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

An image is a read-only package of layers holding the app and everything it needs. A container is one run of that image, with its own writable layer. A registry (Docker Hub, GHCR, ECR) is where you `push` images so other machines can `pull` them.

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

## 1. Images are read-only, containers get a writable layer

You `docker exec` into a container, change a config file, and the app behaves. The next day you start a new container from the same image and the file is back to the original.

The image is never written to. On each `docker run`, Docker puts a writable layer on top of the image's layers, and your edit lives only there. `docker rm` deletes the container along with that layer, while the image stays until you `docker rmi` it. For a change that lasts, edit the Dockerfile and rebuild.

## 2. Registry, repository, tag and digest in an image name

```text
ghcr.io/shop/order-service:1.4.0
└registry┘ └repository──────┘ └tag┘
```

Leave out the registry and Docker assumes Docker Hub. A tag is only a label: push a different image under the same tag and the label moves to it. A digest (`@sha256:…`) is computed from the content, so the same digest always means the same image.

## 3. Move an image to the server with push and pull

The tag has to include the registry name, because that is how `docker push` knows where to send it. On the server you `docker pull` the same name.

```bash
docker login ghcr.io
docker build -t ghcr.io/shop/order-service:1.4.0 .
docker push ghcr.io/shop/order-service:1.4.0
```

## Follow-up questions

- **Is data written inside a container kept?** It survives a stop but goes when the container is removed. Data to keep belongs in a volume.
- **Why avoid the `latest` tag?** You can't tell which version runs, and rollback is hard; production uses specific versions or digests.
- **Built on an Apple-silicon Mac, `exec format error` on the server?** Wrong CPU architecture (arm64 versus amd64); build with `docker buildx build --platform linux/amd64`.
- **Trap:** Patch production through `docker exec`, forget the Dockerfile, and the bug returns on the next deploy, because the new container comes from the old image.
