---
title: Docker Compose
goal: Start the app, the database and the HTTPS front door with one command, the same way they will run on a server.
minutes: 45
---

At the end of the last lesson your app stopped at once in its container, because there is no database at `localhost` in there. A server needs a database, the app and a program that accepts HTTPS. Docker Compose starts them with one command, following the settings in a file.

## Add a health check with Spring Boot Actuator

**A health check is a request Compose uses to find out whether the app is ready for requests.**

The Spring Boot library Actuator adds the path `/actuator/health` for this:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-actuator</artifactId>
        </dependency>
```

The checking request has no token, so allow this one path in `SecurityConfig`, right above the line `.anyRequest()`:

```java file="src/main/java/com/example/expenses/auth/SecurityConfig.java"
.requestMatchers("/actuator/health/**").permitAll()
```

Somebody who is not logged in sees only `UP` (working) or `DOWN` (failing). By default Actuator offers nothing else over HTTP. Then build the image again with the command from the last lesson.

## Write compose.prod.yaml for the database and the app

**Each entry under `services` is one container, and the app starts only once the database passes its health check.**

Create `compose.prod.yaml` next to `compose.yaml`, starting with the database:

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

- `restart: unless-stopped`: Docker restarts the container after an error or a machine restart, unless you stopped it yourself.
- `${DB_PASSWORD:?...}`: comes from the `.env` file next to this one. If it is missing, Compose stops and prints the text after the `?`.
- `pg_isready` checks whether PostgreSQL accepts connections. There is no `ports`, so the database cannot be reached from outside.

Below it, add the `app` service:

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

- `depends_on` with `service_healthy`: waits for the database to pass its health check before starting the app.
- The long line in `healthcheck`: sends a request in place of `curl` and looks for `"UP"`.
- `mem_limit`: the app uses at most 512 MB.

## Use Caddy as a reverse proxy for HTTPS

**Caddy takes HTTPS requests from outside, passes them on to `app`, and obtains and renews the certificate itself.**

A program that does this is called a reverse proxy:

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

`${HTTP_PORT:-80}` means port 80 unless you set `HTTP_PORT`. Also create a `Caddyfile` in the same folder, telling Caddy to compress the answers and pass requests on to `app`:

```text file="Caddyfile"
{$SITE_ADDRESS} {
	encode zstd gzip
	reverse_proxy app:8080
}
```

Add the two new variables at the top of `.env.example`:

```text file=".env.example"
# Your domain. Use localhost to try the whole setup on your own machine.
SITE_ADDRESS=expenses.example.com

# The image that GitHub Actions pushed. To go back to an older version, replace latest with the id of a commit.
APP_IMAGE=ghcr.io/your-github-name/expense-tracker:latest
```

## Reach other containers by service name instead of localhost

**Inside a container, `localhost` is that container itself. To reach another container, use its service name.**

```mermaid
flowchart LR
    A["Browser"] -->|"HTTPS"| B["caddy"]
    subgraph N["Private Compose network"]
        B -->|"app:8080"| C["app"]
        C -->|"db:5432"| D["db"]
    end
    D --> E["Volume db-data"]
```

That is why the app could not connect in the last lesson. Compose creates a private network, where Docker turns a service name such as `db` into the container's IP address.

That address may change when a container is recreated, but the service name does not.

## Run in a separate folder so the volume is not shared

**Two compose files in the same folder that both declare `db-data` share one database.**

Compose puts the folder name in front of the volume name. PostgreSQL reads `POSTGRES_PASSWORD` only when it first creates the database, so the existing one refuses the new password in `.env`:

```text
FATAL: password authentication failed for user "expenses"
```

That is why "Your turn" uses a separate folder.

Do not type `docker compose down -v` out of habit: `down` removes the containers and the network, and `-v` removes the volumes too, which deletes the database without asking.

## Your turn

1. Next to the project folder, create a folder `expenses-server`. Copy into it `compose.prod.yaml`, `Caddyfile`, and `.env.example` renamed to `.env`. A real server needs only those three files, and no source code.
2. Edit `.env`. The two secrets come from the `openssl` commands written in the file (on Windows, run them in Git Bash):

```text
SITE_ADDRESS=localhost
APP_IMAGE=expense-tracker:local
HTTP_PORT=8081
HTTPS_PORT=8443
```

3. In that folder, start the containers and call the health check (PowerShell: use `curl.exe`):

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
`ports` is only needed for connections from outside the Compose network. Containers on the same network call each other directly.
::::

::::deep[What if you remove `condition: service_healthy` from the app?]
The app may start before PostgreSQL is ready, fail to connect and exit. `restart` brings it back, so it works in the end, but the log contains many connection errors.
::::

::::deep[What happens if you change `DB_PASSWORD` in `.env` and run `up` again?]
The app uses the new password while the database keeps the old one, so the app cannot connect. To change the password, you have to change it in PostgreSQL as well, with `ALTER ROLE`.
::::

## When an interviewer asks

:::interview[In Docker Compose, how does the app find the database?]{level=junior}
**By its service name. Compose puts the containers on one network, and Docker turns the name into an address.**

`localhost` would be wrong, because inside a container it means that container. The database does not need a published port. The app waits until the database is ready through `depends_on` with `service_healthy`.
:::
