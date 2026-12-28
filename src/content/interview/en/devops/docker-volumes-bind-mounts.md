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

Removing a container removes the files written in it, so data you want to keep must live outside. A named volume is managed by Docker, a bind mount is a host folder, and tmpfs lives in RAM.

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

## 1. Running `docker rm` on a Postgres container

Without a volume you named, the tables and rows belong to that one container. Remove it, start another, and you get an empty database. The first line below puts the data in a named volume, `pgdata`, so the next container that mounts it finds everything.

```bash
docker run -d -v pgdata:/var/lib/postgresql postgres:18                         # named volume
# postgres 17 and older mount /var/lib/postgresql/data; 18+ uses /var/lib/postgresql (the wrong path loses data)
docker run -d --mount type=bind,src="$PWD"/config,dst=/app/config,readonly app   # bind mount
```

The last line is a bind mount: edit a file in `config` on your machine and the container sees it at once. It depends on each machine's paths and file permissions, so keep DB data in a named volume. tmpfs is for temp files or secrets and is gone when the container stops.

## 2. After mounting, the image's files disappear

The image ships `/app/config/application.yml`, you bind mount an empty host folder at `/app/config`, and the app says the file is missing. A bind mount hides everything that was in the target folder.

A named volume differs: if it is empty, Docker copies the image's existing files into it on the first mount.

## 3. Cleaning up volumes without losing the database

`docker volume ls` lists them and `docker volume rm pgdata` deletes one for good. With Compose, `docker compose down` keeps named volumes, so the data is there on the next `up`. Only adding `-v` deletes them.

## Follow-up questions

- **Backing up a PostgreSQL volume?** Use `pg_dump`; copying raw files while the DB runs can give a broken copy.
- **Two containers sharing one volume?** Possible, but two PostgreSQL servers on one data folder will corrupt it.
- **Permission denied on a bind mount?** The UID running in the container differs from the folder's owner on the host; `chown` the folder to that UID.
- **Trap:** Declaring a volume doesn't make the data safe by itself. Mount it at the wrong path and Postgres writes somewhere else, which you only discover after removing the container.
