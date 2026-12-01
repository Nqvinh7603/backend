---
title: "What is a Docker volume? How do named volumes, bind mounts and tmpfs differ?"
level: junior
access: free
order: 270
subtopic: docker
tags: [docker, volume, storage]
posts: [docker-cho-spring-boot]
related: [docker-compose-when-to-use, docker-image-container-registry, docker-common-commands]
quiz:
  question: "You run Postgres with compose and a named volume, then `docker compose down`. On the next `up`, what happens to the data?"
  options:
    - "Gone, because `down` removes the containers and every attached volume"
    - "Still there: `down` keeps volumes, only `down -v` deletes them"
    - "Only kept with a bind mount; a named volume is deleted"
    - "Gone, because named volume data lives in the container's writable layer"
  answer: 1
  why: "A named volume lives outside the container lifecycle; `docker compose down` does not remove it, only `down -v` does. The container's writable layer is what is lost when a container is removed."
---

## Short answer

Files written in a container live in the **temporary writable layer** and are **lost when the container is removed**; data you must keep goes in a **volume**, outside the container's lifecycle. Three kinds: **named volume**, **bind mount**, **tmpfs**.

```mermaid
flowchart TD
  Q["What is the data?"] -->|"DB, uploads to keep"| V["Named volume"]
  Q -->|"code, config in dev"| B["Bind mount host folder"]
  Q -->|"secrets, temp files"| T["tmpfs in RAM"]
  Q -->|"no need to keep"| L["Writable layer, gone on rm"]
```

**3 points to say:**

1. **Named volume** (managed by Docker) for DB data, **bind mount** for code/config in dev, **tmpfs** for sensitive temp files.
2. An **empty** named volume gets the image's content copied in; a **bind mount hides** whatever was at that path.
3. `docker compose down` keeps volumes, only **`down -v`** deletes them; use `--mount` so a wrong mount **fails loudly**.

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

## Follow-up questions

- **How do you back up a PostgreSQL volume?** Use `pg_dump` or `pg_basebackup`; copying raw files while the DB runs easily gives a broken copy.
- **Can several containers share a volume?** Yes, but two processes writing the same file must handle locking themselves; two PostgreSQL servers on one data directory corrupt it.
- **Trap:** "`docker compose down` loses the DB data." Only `down -v` removes volumes; but mount the wrong path and the data sits in an anonymous volume and can still be lost.

::::deep[The postgres:18 image changed its data path]
Since `postgres:18`, the default data directory is `/var/lib/postgresql/18/docker` and the volume declared in the image is `/var/lib/postgresql`. An old compose file mounting `/var/lib/postgresql/data` makes the real data land in an **anonymous volume**; after `down` and `up` the DB looks empty. Mount `/var/lib/postgresql`, or set `PGDATA` explicitly.

Bind mounts on Docker Desktop (macOS, Windows) go through a file-sharing layer between the machine and the VM and are much slower than named volumes; keep large build directories (`node_modules`, `target`) in named volumes.
::::
