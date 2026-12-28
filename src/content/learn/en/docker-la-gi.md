---
title: What is Docker
goal: Understand images, containers, volumes and ports, and know what a container really is.
minutes: 35
---

Ever since the lesson about PostgreSQL you have been typing `docker compose up -d --wait`. You never installed PostgreSQL, yet one is running and holds all your expenses. Where did it come from, and where exactly is it?

Your own app will soon run the same way, so it is worth a proper look.

## Fetched from a store

Open a terminal in the project folder (Ubuntu: add `sudo` as before):

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

If every command answers `failed to connect to the docker API` or `Cannot connect to the Docker daemon`, Docker is not running. Open Docker Desktop.

The `IMAGE` column says `postgres:19`. An image is a read-only package of files with the PostgreSQL program and everything it needs. The first time you typed the command, Docker downloaded this package from Docker Hub, a store of images on the internet, also called a registry. Because everything is in the package, it runs the same way on any machine with Docker.

One running copy of an image is a container, and this one is called `expenses-db-1`. An image is to a container what a class is to an object: one image can produce many containers. Make another one to use once; `--rm` removes it as soon as it finishes:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

## From the inside, then from the outside

`exec` runs one more command in a running container. Ask which processes it has:

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

There is PostgreSQL and the `ps` command you just typed, nothing else. It looks like a separate computer with nothing else installed. Now stand outside and ask about the very same thing:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

Look at `PID`, the number of the process. On the inside it believes it is number 1. On the outside it is 8973, one among many others. A container is an ordinary Linux process. There is no machine in there.

The impression of a separate machine is made by the Linux kernel, the core of the operating system. The kernel lets this process see only its own files, its own network and its own list of processes, a mechanism called a namespace. It can also set a maximum for CPU and memory, with a cgroup. And because all it does is start a process, a container starts very quickly.

Windows and macOS have no Linux kernel. So Docker Desktop quietly runs a Linux virtual machine, a simulated computer with a kernel of its own, and all containers live inside it. Type `docker compose exec db uname -s`, which asks for the name of the kernel, and every computer answers `Linux`.

## What you lose with a container

All containers started from `postgres:19` read the same image. When they write, each one writes to a layer of its own, so they do not break each other's files:

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    static class Container {
        final Map<String, String> image;
        final Map<String, String> ownLayer = new HashMap<>();

        Container(Map<String, String> image) {
            this.image = image;
        }

        void write(String file, String text) {
            ownLayer.put(file, text);
        }

        String read(String file) {
            return ownLayer.containsKey(file) ? ownLayer.get(file) : image.get(file);
        }
    }

    public static void main(String[] args) {
        Map<String, String> image = Map.of("/version", "PostgreSQL 19");
        Container first = new Container(image);
        first.write("/tmp/note", "hello");
        Container second = new Container(image);
        IO.println("Box 1: " + first.read("/version") + ", " + first.read("/tmp/note"));
        IO.println("Box 2: " + second.read("/version") + ", " + second.read("/tmp/note"));
    }
}
```

```output
Box 1: PostgreSQL 19, hello
Box 2: PostgreSQL 19, null
```

Deleting a container deletes that layer. Had your expenses been written there, they would have vanished with your first `docker compose down`. They are still here because `compose.yaml` attaches a volume called `db-data`, a folder that Docker manages and keeps outside the container:

```mermaid
flowchart LR
    R["Registry"] -->|"download"| I["Image postgres:19"]
    I -->|"run"| C["Container db"]
    A["App at localhost"] -->|"port 5432"| C
    C -->|"writes data"| V["Volume db-data"]
```

One flag to be careful with: `docker compose down` deletes the container and keeps the volume, while `docker compose down -v` deletes the volume too. The data is gone for good, and Docker does not ask.

## The door at 5432

Your app runs outside the container and can still reach the database, because of `127.0.0.1:5432->5432/tcp` in the first table. Whoever knocks on port 5432 of your machine is led to port 5432 of the container.

The `127.0.0.1` part means that only callers from this machine are let in. If you shorten it to `"5432:5432"`, the port is open on every network address of your machine, and anyone on the same Wi-Fi may knock. On a Linux server it is worse: Docker adds its own network rules, so the firewall `ufw` does not block that port.

## Your turn

Delete the container and see what is lost and what stays.

1. Write a file inside the container and read it back:

```bash
docker compose exec db sh -c "echo hello > /tmp/note.txt"
docker compose exec db cat /tmp/note.txt
```

2. Delete the container and create a new one. Do not add `-v`:

```bash
docker compose down
docker compose up -d --wait
```

3. Read the file again with the `cat` command from step 1. You are right when it is gone:

```text
cat: /tmp/note.txt: No such file or directory
```

4. Start the app and list your expenses. They are still there, because they are in the volume. Type `docker volume ls` to see its name, which ends in `_db-data`.

## Check yourself

::::deep[You start two containers from `postgres:19`. Does your machine keep two copies of the image?]
No. Both containers read the same image. Each one only adds its own layer for writing.
::::

::::deep[What happens to a container when its main process ends?]
The container stops too, because it is that process. When a Java app in a container fails and exits, the container exits with it.
::::

::::deep[The container `db` is running, but `compose.yaml` has no `ports`. Can the app on your machine connect?]
Not through `localhost`. PostgreSQL still listens on port 5432, but inside the container's own network. It is `ports` that opens a way in from your machine.
::::

## When an interviewer asks

:::interview[How is a container different from a virtual machine?]{level=junior}
**A container is a process with its own view and its own limits, sharing the kernel of the host. A virtual machine has a whole operating system with its own kernel.**

So a container is light and starts fast, while a virtual machine is more strongly separated. On Windows and macOS, Docker runs Linux containers inside a Linux virtual machine.
:::
