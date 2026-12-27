---
title: Docker Compose
goal: Start the app, the database and the HTTPS front door with one command, the same way they will run on a server.
minutes: 45
---

Your image runs, but it looks for a database on `localhost` and finds none. A server also needs a program that takes care of HTTPS. Starting three containers by hand, in the right order and with the right passwords, after every restart of the machine, is asking for mistakes.

## In plain words

**Docker Compose** reads one YAML file that describes every container you need, then starts, connects and stops them together. Each entry under `services` is one container.

You already have `compose.yaml`, which starts the database while you write code. Now we write a second file for the server, with three services:

| Service | Its job |
| --- | --- |
| `db` | PostgreSQL |
| `app` | The image you just built |
| `caddy` | Takes HTTPS from outside and passes it on to `app` |

A program that stands at the door like `caddy` is called a **reverse proxy**.

## Try it

**Step 1.** Compose needs somewhere to ask "are you alive yet?". **Actuator** is a Spring Boot library that adds the path `/actuator/health` for this:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-actuator</artifactId>
        </dependency>
```

Whoever asks has no token, so open this one path in `SecurityConfig`, right above the line `.anyRequest()`:

```java file="src/main/java/com/example/expenses/auth/SecurityConfig.java"
.requestMatchers("/actuator/health/**").permitAll()
```

A stranger who calls it sees only `UP` or `DOWN`, no details. By default Actuator offers nothing else over HTTP. Build the image again with the command from the last lesson, because the code has changed.

**Step 2.** Create `compose.prod.yaml` next to `compose.yaml`, starting with the database:

```yaml file="compose.prod.yaml"
services:
  db:
    image: postgres:19
    restart: unless-stopped
    environment:
      POSTGRES_DB: expenses
      POSTGRES_USER: expenses
      POSTGRES_PASSWORD: ${DB_PASSWORD:?Set DB_PASSWORD in .env}
    # No ports: only the other containers can reach the database.
    volumes:
      - db-data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U expenses -d expenses"]
      interval: 5s
      timeout: 3s
      retries: 10
```

- `restart: unless-stopped`: if the container dies or the machine restarts, Docker starts it again, unless you stopped it yourself.
- `${DB_PASSWORD:?...}`: taken from the `.env` file next to this one. If it is missing, Compose stops and prints the rest of the text.
- There is no `ports`, so the database cannot be reached from outside.

**Step 3.** Add the app:

```yaml file="compose.prod.yaml"
  app:
    image: ${APP_IMAGE:?Set APP_IMAGE in .env}
    restart: unless-stopped
    environment:
      # "db" is the service name above. Compose turns it into an address.
      DB_URL: jdbc:postgresql://db:5432/expenses
      DB_USER: expenses
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET:?Set JWT_SECRET in .env}
    mem_limit: 512m
    depends_on:
      db:
        condition: service_healthy
    healthcheck:
      # The image has no curl, so bash opens the connection itself.
      test:
        - CMD
        - bash
        - -c
        - exec 3<>/dev/tcp/127.0.0.1/8080 && printf 'GET /actuator/health/readiness HTTP/1.0\r\n\r\n' >&3 && grep -q '"UP"' <&3
      interval: 10s
      timeout: 3s
      start_period: 60s
      start_interval: 2s
      retries: 3
```

- `environment` holds the environment variables that `application.properties` is waiting for.
- `depends_on` with `service_healthy`: start the app only once the database answers.
- `healthcheck` sends a request to `/actuator/health/readiness` and looks for `"UP"`. That long line does the job of `curl`.
- `mem_limit`: the app may use at most 512 MB.

**Step 4.** Add the front door and declare the volumes:

```yaml file="compose.prod.yaml"
  caddy:
    image: caddy:2.11-alpine
    restart: unless-stopped
    environment:
      SITE_ADDRESS: ${SITE_ADDRESS:?Set SITE_ADDRESS in .env}
    ports:
      - "${HTTP_PORT:-80}:80"
      - "${HTTPS_PORT:-443}:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      # The certificates live here. Losing this volume means asking for new ones.
      - caddy-data:/data
    depends_on:
      app:
        condition: service_healthy

volumes:
  db-data:
  caddy-data:
```

`${HTTP_PORT:-80}` means 80 unless you set something else. Caddy reads a file called `Caddyfile`. Create it in the same folder:

```text file="Caddyfile"
{$SITE_ADDRESS} {
	encode zstd gzip
	reverse_proxy app:8080
}
```

For requests to this address, compress the answers and pass the requests on to `app` on port 8080.

**Step 5.** Add this at the top of `.env.example`:

```text file=".env.example"
# Your domain. Use localhost to try the whole setup on your own machine.
SITE_ADDRESS=expenses.example.com

# The image that GitHub Actions pushed. To go back to an older version, replace latest with the id of a commit.
APP_IMAGE=ghcr.io/your-github-name/expense-tracker:latest
```

## Inside the machine

```mermaid
flowchart LR
    A["Browser"] -->|"HTTPS"| B["caddy"]
    subgraph N["Private Compose network"]
        B -->|"app:8080"| C["app"]
        C -->|"db:5432"| D["db"]
    end
    D --> E["Volume db-data"]
```

Compose creates a private network for the three containers. Each container has its own address, and Docker answers the question "where is `db`?". The address may change whenever a container is recreated. The name does not.

Inside a container, `localhost` means **that container itself**. There is no PostgreSQL inside the `app` container, which is why the app failed in the last lesson.

## Common mistakes

**Running the server setup inside the project folder.** Compose names volumes after the folder. Two files in one folder, both with `db-data`, share **the same database**. PostgreSQL reads `POSTGRES_PASSWORD` only when it creates the database for the first time, so the old password still counts:

```text
FATAL: password authentication failed for user "expenses"
```

That is why you use a separate folder below.

**Typing `down -v` out of habit.** `down` removes the containers and the network and keeps the data. With `-v` it removes the volumes too. That **deletes the database**, without asking.

## Your turn

1. Next to the project folder, create a folder `expenses-server`. Copy into it `compose.prod.yaml`, `Caddyfile`, and `.env.example` renamed to `.env`. A real server will hold no more than that, and no source code.
2. Edit `.env`. The two secrets come from the `openssl` commands written in the file (on Windows, run them in Git Bash):

```text
SITE_ADDRESS=localhost
APP_IMAGE=expense-tracker:local
HTTP_PORT=8081
HTTPS_PORT=8443
```

3. In that folder, start everything and say hello (PowerShell: `curl.exe`):

```bash
docker compose -f compose.prod.yaml up -d --wait
docker compose -f compose.prod.yaml ps
curl -k https://localhost:8443/actuator/health
```

`-k` skips the certificate check, because for `localhost` Caddy signs the certificate itself. Use it only on your own machine.

4. Save this line as `user.json`:

```json
{"email": "lan@example.com", "password": "correct horse battery"}
```

Register, stop everything, start again, then count:

```bash
curl -k --json "@user.json" https://localhost:8443/api/auth/register
docker compose -f compose.prod.yaml down
docker compose -f compose.prod.yaml up -d --wait
docker compose -f compose.prod.yaml exec db psql -U expenses -d expenses -c "select count(*) from app_user"
```

You got it right when `curl` answers `"status":"UP"`, the `PORTS` column has an arrow `->` only in the `caddy` row, and the count is 1. If the app fails, read `docker compose -f compose.prod.yaml logs app`.

## Check yourself

::::deep[Why does `DB_URL` say `db:5432` although the database publishes no port?]
`ports` opens a door to the outside of the machine. Containers on the same network call each other directly and never use that door.
::::

::::deep[What if you remove `condition: service_healthy` from the app?]
The app may start before PostgreSQL is ready, fail to connect and exit. `restart` brings it back, so it works in the end, but the log fills up with errors that mean nothing.
::::

::::deep[What happens if you change `DB_PASSWORD` in `.env` and run `up` again?]
The app uses the new password while the database keeps the old one, so the app cannot get in. A real change has to happen in PostgreSQL as well, with `ALTER ROLE`.
::::

## When an interviewer asks

:::interview[In Docker Compose, how does the app find the database?]{level=junior}
**By its service name. Compose puts the containers on one network, and Docker turns the name into an address.**

`localhost` would be wrong, because inside a container it means that container. The database does not need a published port. The app waits until the database is healthy through `depends_on` with `service_healthy`.
:::
