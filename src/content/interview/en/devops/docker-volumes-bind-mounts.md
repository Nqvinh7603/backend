---
status: hidden
title: "What is a Docker volume? How do named volumes, bind mounts and tmpfs differ?"
level: junior
access: pro
order: 380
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
  wrong:
    - "`down` removes containers and networks only. Volumes go only when you add `-v`."
    - "A named volume lives outside the container just like a bind mount, so `down` touches neither."
    - "A named volume is separate storage managed by Docker, apart from the writable layer; only files outside it die with the container."
---

## Short answer

Files written inside a container live in a **temporary writable layer** and are **lost when the container is deleted**. Data to keep goes in a **volume**, which lives outside the container. Three kinds: **named volume**, **bind mount**, **tmpfs**.

```mermaid
flowchart TD
  Q["What is the data?"] -->|"DB, uploads to keep"| V["Named volume"]
  Q -->|"code, config in dev"| B["Bind mount host folder"]
  Q -->|"secrets, temp files"| T["tmpfs in RAM"]
  Q -->|"no need to keep"| L["Writable layer, gone on rm"]
```


**3 points to say:**

1. Named volumes for DB data.
2. Bind mounts for code and config in dev.
3. `down` keeps volumes, `down -v` deletes them.

## 1. How do the three differ?

Like a hotel room versus a luggage locker: things left in the room (container) are cleared at checkout; things in the locker (volume) are still there when you return.

| | Named volume | Bind mount | tmpfs |
|---|---|---|---|
| Lives in | Docker-managed area | a host folder you choose | RAM |
| Survives `docker rm` | yes | yes | no |
| Fits | DB data, uploads | code, config in dev | temp files, secrets |

```bash
docker run -d -v pgdata:/var/lib/postgresql postgres:18                         # named volume
# postgres 17 and older mount /var/lib/postgresql/data; 18+ uses /var/lib/postgresql (the wrong path loses data)
docker run -d --mount type=bind,src="$PWD"/config,dst=/app/config,readonly app   # bind mount
```

## 2. Mounting over a folder that has files in the image?

- **Empty named volume**: Docker copies the image's existing content into it the first time.
- **Bind mount**: **hides** the image's content; an empty host folder means the app sees nothing.

## 3. Cleaning up volumes?

`docker volume ls` to list, `docker volume rm pgdata` to delete the data for good. With compose, `docker compose down` keeps volumes; only `down -v` deletes them.

## Follow-up questions

- **Backing up a PostgreSQL volume?** Use `pg_dump`; copying raw files while the DB runs can give a broken copy.
- **Two containers sharing one volume?** Possible, but two PostgreSQL servers on one data folder will corrupt it.
- **Permission denied on a bind mount?** The UID running in the container differs from the folder's owner on the host; `chown` the folder to that UID.
- **Trap:** "`docker compose down` loses DB data." Only `down -v` deletes volumes; but a wrong mount path can still lose data.
