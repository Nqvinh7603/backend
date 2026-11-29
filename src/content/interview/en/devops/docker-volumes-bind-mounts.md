---
title: "What is a Docker volume? How do named volumes, bind mounts and tmpfs differ?"
level: junior
access: free
order: 270
subtopic: docker
tags: [docker, volume, storage]
posts: [docker-cho-spring-boot]
related: [docker-compose-when-to-use, docker-image-container-registry, docker-common-commands]
---

## Short answer

Files written inside a container live in a **temporary writable layer** that is **lost when the container is removed**. A **volume** is storage **outside the container's lifecycle**, mounted at a path inside it. There are three kinds: **named volumes** (managed by Docker, right for DB data), **bind mounts** (a specific host directory, right for code and config in development), and **tmpfs** (RAM only, gone on stop, right for sensitive temporary files).

## 1. How do the three differ?

| | Named volume | Bind mount | tmpfs |
|---|---|---|---|
| Where it lives | Docker-managed area (`/var/lib/docker/volumes`) | A path you choose on the host | RAM |
| Survives `docker rm` | Yes | Yes (it is a host directory) | No |
| Good for | DB data, uploads | Code, config in development | Secrets, temp files |
| File ownership | Handled by Docker | Host UIDs, often mismatched | |

```bash
docker volume create pgdata
docker run -d -v pgdata:/var/lib/postgresql postgres:18          # named volume
docker run -d --mount type=bind,src="$PWD"/config,dst=/app/config,readonly app   # bind
docker run -d --tmpfs /tmp app                                    # tmpfs
```

`--mount` is longer than `-v` but explicit, and **fails** if the source directory doesn't exist; `-v` with a bind path **silently creates an empty directory**, an easy mistake.

## 2. What happens when you mount onto a directory that already has files in the image?

- **An empty named volume**: Docker **copies the image's existing content** into the volume the first time.
- **A bind mount**: **hides** the image's content behind the host directory; an empty host directory means the app sees an empty directory.
- That is why a bind mount over `/app` can make the app "lose" its jar.

## 3. Managing and cleaning up volumes?

```bash
docker volume ls
docker volume inspect pgdata      # Mountpoint on the host
docker volume rm pgdata           # deletes the data for good
docker volume prune               # only unused anonymous volumes; add -a for named ones
```

## Summary

- A container's writable layer dies with it; data to keep goes in a volume.
- Named volumes for data, bind mounts for code/config, tmpfs for temp files.
- An empty named volume gets the image content copied in; a bind mount hides it.
- Use `--mount` for explicit errors.

## Follow-up questions

- **How do you back up a PostgreSQL volume?** Use `pg_dump` or `pg_basebackup`; copying raw files while the DB runs easily gives a broken copy.
- **Can several containers share a volume?** Yes, but two processes writing the same file must handle locking themselves; two PostgreSQL servers on one data directory corrupt it.
- **Trap:** "`docker compose down` loses the DB data." Only `down -v` removes volumes; but mount the wrong path and the data sits in an anonymous volume and can still be lost.

::::deep[The postgres:18 image changed its data path]
Since `postgres:18`, the default data directory is `/var/lib/postgresql/18/docker` and the volume declared in the image is `/var/lib/postgresql`. An old compose file mounting `/var/lib/postgresql/data` makes the real data land in an **anonymous volume**; after `down` and `up` the DB looks empty. Mount `/var/lib/postgresql`, or set `PGDATA` explicitly.

Bind mounts on Docker Desktop (macOS, Windows) go through a file-sharing layer between the machine and the VM and are much slower than named volumes; keep large build directories (`node_modules`, `target`) in named volumes.
::::
