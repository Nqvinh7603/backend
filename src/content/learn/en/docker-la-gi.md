---
title: What is Docker
goal: Understand images, containers, volumes and ports, and know what a container really is.
minutes: 35
---

Ever since the lesson about PostgreSQL you have been typing `docker compose up -d --wait`. You never installed PostgreSQL on your machine, yet it is running and storing your expenses. Docker downloaded it and runs it in a container.

## An image is a package, a container is a running copy of it

**An image is a read-only package of files with a program and everything it needs. A container is one running copy of that image.**

Open a terminal in the project folder (Ubuntu: add `sudo` as before). If you see `failed to connect to the docker API` or `Cannot connect to the Docker daemon`, Docker is not running, so open Docker Desktop.

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

- `postgres:19` is the image. The first time, Docker downloaded it from Docker Hub, a registry, which means an online store of images.
- `expenses-db-1` is the container running from that image.

An image is to a container what a class is to an object: one image can produce many containers. Create another one just to print the version number; `--rm` removes it as soon as it finishes:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

## A container is an isolated Linux process

**A container is a process, meaning a running program, that Linux keeps isolated. There is no virtual machine inside.**

`exec` runs the command `ps` in the container to list the processes (the list is shortened):

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

Now look from outside. The same PostgreSQL process has the number (`PID`) 1 inside and 8973 outside:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

The Linux kernel, the core of the operating system, isolates the process with two mechanisms:

| Mechanism | What it does |
| --- | --- |
| Namespaces | The process sees only the files, network and process list of its own container |
| Cgroups | Limit how much CPU and memory the container may use |

Starting a container only means starting a process, so it is very quick. Windows and macOS have no Linux kernel, so Docker Desktop runs a Linux virtual machine in the background, a computer simulated in software with its own kernel. All containers run inside it.

## A volume keeps data when the container is deleted

**When you delete a container, the files in its own layer go with it. Data you want to keep has to be in a volume.**

Containers started from one image all read that image, but each one writes files to a layer of its own. The Java code below imitates this; each "Box" is a container:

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

A volume is a folder that Docker manages and keeps outside the container. `compose.yaml` attaches the volume `db-data` to the container to hold your expenses:

```mermaid
flowchart LR
    R["Registry"] -->|"download"| I["Image postgres:19"]
    I -->|"run"| C["Container db"]
    A["App at localhost"] -->|"port 5432"| C
    C -->|"writes data"| V["Volume db-data"]
```

| Command | Container | Volume |
| --- | --- | --- |
| `docker compose down` | Deleted | Kept |
| `docker compose down -v` | Deleted | Deleted for good, and Docker does not ask |

## The ports entry opens a port into the container

**The `ports` entry in `compose.yaml` forwards connections from a port on your machine to a port of the container.**

A port is a number that says which program on a machine a connection should go to. Thanks to `ports`, your app can run outside the container and still reach the database on port 5432.

| Address | Who can connect |
| --- | --- |
| `127.0.0.1:5432->5432/tcp` (in the first output) | Only this machine |
| Shortened to `"5432:5432"` | The port is open on every network address, and other machines on the same Wi-Fi may be able to connect |

On a Linux server the short form is even more dangerous: Docker adds its own network rules, so the firewall `ufw` does not block that port.

## Your turn

You will delete the container to check which data is lost and which stays.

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
Not through `localhost`. PostgreSQL still listens on port 5432, but inside the container's own network. Only with `ports` are connections from your machine forwarded into the container.
::::

## When an interviewer asks

:::interview[How is a container different from a virtual machine?]{level=junior}
**A container is an isolated process with resource limits, sharing the kernel of the machine it runs on. A virtual machine has a whole operating system with its own kernel.**

So a container is light and starts fast, while a virtual machine is more strongly isolated. On Windows and macOS, Docker runs Linux containers inside a Linux virtual machine.
:::
