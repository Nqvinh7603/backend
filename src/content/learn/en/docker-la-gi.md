---
title: What is Docker
goal: Understand images, containers, volumes and ports, and know what a container really is.
minutes: 35
---

You typed `docker compose up -d --wait` and had PostgreSQL 19 without installing anything. Before you put your own app into a box like that, you should know what is inside the box.

## In plain words

**Docker** packs a program together with everything it needs, such as libraries and settings files, so that it runs the same way wherever there is Docker.

| Word | What it is | In the project |
| --- | --- | --- |
| **Image** | A read-only package of files: the program and all it needs | `postgres:19` |
| **Container** | One running copy of an image | `db` in `compose.yaml` |
| **Registry** | A store of images on the internet | Docker Hub, where `postgres:19` was downloaded from |
| **Volume** | A place for data outside the container | `db-data` |
| **Port** | A way in from your machine to the container | `127.0.0.1:5432:5432` |

An image is to a container what a class is to an object: one image can produce many containers, each with a state of its own.

## Try it

Open a terminal in the project folder (Ubuntu: add `sudo` as before). Start the database:

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

`127.0.0.1:5432->5432/tcp`: whoever knocks on port 5432 of your machine is led to port 5432 of the container.

**A container to use once.** `--rm` removes it as soon as it finishes:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

**Look inside.** `exec` runs one more command in a running container, here `ps`, which lists processes:

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

The box holds only PostgreSQL and the command you just typed. **Look in from the outside**, at the very same process:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

The `PID` column is the number of the process. On the inside it is number 1, on the outside it is 8973.

## Inside the machine

**A container is an ordinary Linux process.** There is no machine in there. It differs in three ways, and all three are the work of the Linux kernel, the core of the operating system:

- **Its own view** (**namespace**): it sees its own files, its own network, its own list of processes. That is why it believes it is number 1.
- **Its own limits** (**cgroup**): you can set a maximum for CPU and memory.
- **Files from the image**: reads come from the image, writes go into a layer that belongs to this container.

The third point explains how many containers can share one image without breaking each other's files:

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

Deleting a container deletes that layer. Data you want to keep has to live in a **volume**, a folder that Docker manages and attaches to the container:

```mermaid
flowchart LR
    R["Registry"] -->|"download"| I["Image postgres:19"]
    I -->|"run"| C["Container db"]
    A["App at localhost"] -->|"port 5432"| C
    C -->|"writes data"| V["Volume db-data"]
```

**And on Windows and macOS?** A Linux container needs a Linux kernel, which neither of them has. Docker Desktop quietly runs a Linux **virtual machine**: a simulated computer with a kernel of its own. All containers live inside it. Type `docker compose exec db uname -s`, which asks for the name of the kernel, and every computer answers `Linux`.

A container starts quickly because it only means starting a process. In return, its walls are thinner than those of a virtual machine: containers share one kernel, so a hole in the kernel can affect them all.

## Common mistakes

**Docker is not running.** Every command answers `failed to connect to the docker API` or `Cannot connect to the Docker daemon`. Open Docker Desktop and try again.

**Adding `-v` to `down`.** `docker compose down` deletes the container and keeps the volume. `docker compose down -v` deletes the volume too, and the data is gone for good.

**Writing `"5432:5432"` without `127.0.0.1`.** The port is then open on every network address of your machine, so anyone on the same Wi-Fi may knock. On a Linux server it is worse: Docker adds its own network rules, so the firewall `ufw` does not block that port.

## Your turn

See for yourself what is lost and what stays.

1. Write a file inside the container and read it back:

```bash
docker compose exec db sh -c "echo hello > /tmp/note.txt"
docker compose exec db cat /tmp/note.txt
```

2. Delete the container and create a new one:

```bash
docker compose down
docker compose up -d --wait
```

3. Read the file again. You are right when it is **gone**:

```text
cat: /tmp/note.txt: No such file or directory
```

4. Start the app and list your expenses. They are **still there**, because they are in the volume. Type `docker volume ls` to see its name, which ends in `_db-data`.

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
