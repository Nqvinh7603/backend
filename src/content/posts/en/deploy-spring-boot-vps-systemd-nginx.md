---
status: hidden
title: "Deploy Spring Boot to a Linux VPS: systemd, Nginx HTTPS and blue-green rollback"
description: "From `nohup java -jar` to deploys where nobody sees a 502, on a single Ubuntu 26.04 VPS. Take it in order: let systemd look after the app, put Nginx and HTTPS in front, then run two versions side by side so switching and rolling back take seconds."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [deployment, linux, systemd, nginx, blue-green, docker-compose]
---

:::summary
One VPS is enough for smooth deploys. Let systemd restart the app when it dies or the machine reboots, let Nginx hold HTTPS, then run the new version next to the old one and move customers over only once it is healthy. Keep the old version running for a few more minutes, and going back takes seconds.
:::

Your service runs on a 4 GB VPS with `nohup java -jar app.jar &`. Every deploy means killing the old version, starting the new one, and 40 seconds of 502 pages for customers. Last night the provider rebooted the machine. The app didn't come back, and nobody called until 8 in the morning.

You don't need Kubernetes for this. Do the three things below in order, and each one helps as soon as it is done.

## Run Spring Boot under systemd so it restarts by itself

The first job is to have the app come back after a reboot like last night's. Ubuntu comes with systemd, the program that starts and watches the services on the machine. You describe the app in a file called a unit file:

```ini
# /etc/systemd/system/order-api.service
[Unit]
Description=Order API
After=network-online.target
Wants=network-online.target

[Service]
User=app
EnvironmentFile=/etc/order-api/app.env
ExecStart=/usr/bin/java -Xmx512m -jar /opt/order-api/app.jar
Restart=on-failure
RestartSec=5
SuccessExitStatus=143

[Install]
WantedBy=multi-user.target
```

Run `systemctl enable --now order-api`. From now on a crashed app is started again after 5 seconds, a reboot brings it back, and `journalctl -u order-api -f` shows the log. The database password goes in `app.env` with mode 600. After editing the unit file, remember `systemctl daemon-reload`, or systemd keeps using the old one.

## Set up Nginx as a reverse proxy with HTTPS from certbot

The app is exposing port 8080 to the Internet without HTTPS. Put Nginx in front to receive requests on ports 80 and 443 and pass them to the app, and have the app listen on `127.0.0.1` only. Point your domain at the machine and run `sudo certbot --nginx -d api.example.com`; certbot gets the certificate, edits the Nginx config and redirects HTTP to HTTPS for you. Leave port 80 open, because every renewal needs it. Run `certbot renew --dry-run` today to check that renewal works before the certificate expires.

The firewall opens only 22, 80 and 443. If the app runs in Docker there is one more thing to watch: `ports: "8081:8080"` opens the port to the Internet even when ufw blocks it. Write `127.0.0.1:8081:8080`.

## Blue-green deploys with Docker Compose and Nginx reload

That leaves the 40 seconds of 502 errors on every deploy. They happen between the moment the old version stops and the moment the new one is ready. The fix is to start the new version first, move requests over, and only then stop the old one, which is called a blue-green deploy.

```mermaid
flowchart TD
  U["Users over HTTPS"] --> N["Nginx :443, Let's Encrypt cert"]
  N --> B["blue :8081, live version"]
  N -.-> G["green :8082, new version"]
  B --> D["PostgreSQL"]
  G --> D
```

From this step the app runs under Docker Compose, and `restart: unless-stopped` takes over from the unit file above. Compose has two services, `blue` (`127.0.0.1:8081`) and `green` (`127.0.0.1:8082`), both using `image: registry.example.com/order-api:${TAG}`. The Nginx config contains `upstream app { include /etc/nginx/upstream-app.conf; }`, and the script only has to change that small file:

```bash
#!/usr/bin/env bash
set -euo pipefail
TAG="${1:?image tag required}"
cd /opt/order-api
LIVE=$(cat live)                                            # blue or green
if [ "$LIVE" = blue ]; then NEXT=green PORT=8082; else NEXT=blue PORT=8081; fi
TAG="$TAG" docker compose up -d --no-deps "$NEXT"           # new version next to the old
for i in $(seq 1 30); do                                    # wait up to 60 seconds
  curl -fsS "http://127.0.0.1:$PORT/actuator/health/readiness" >/dev/null && break
  [ "$i" = 30 ] && { echo "$NEXT unhealthy, keeping $LIVE"; exit 1; }
  sleep 2
done
echo "server 127.0.0.1:$PORT;" | sudo tee /etc/nginx/upstream-app.conf >/dev/null
sudo nginx -t                                               # a bad config stops the script here
sudo systemctl reload nginx                                 # switch traffic, no dropped requests
echo "$NEXT" > live
# rollback: write $LIVE's port back into the upstream, reload Nginx, write $LIVE to the live file
```

`reload` doesn't interrupt running requests: the old Nginx workers finish the requests they hold before they exit, and new workers accept requests with the new config. If the new version isn't healthy after 60 seconds the script stops, and customers stay on the old one without noticing.

Don't fold it into one line as `nginx -t && systemctl reload nginx`. With `set -e`, bash carries on when the left side of `&&` fails, the `live` file is written wrongly, and the next deploy replaces the very version that is serving customers.

`/actuator/health/readiness` is there by default since Spring Boot 4. On Boot 3 outside Kubernetes, turn on `management.endpoint.health.probes.enabled=true`.

## Rollback, migrations and RAM while both versions run

While the old version is running you can roll back quickly, so leave it up for another 5 to 10 minutes. To roll back, write the old port into the upstream file, reload Nginx, then write the old version's name (`blue` or `green`) into the `live` file. If you forget that last step, the next deploy replaces the version that is serving customers.

A rollback only works if the database is still compatible with the old code. Both versions share one PostgreSQL, so a migration that renames or drops a column in the same deploy breaks the old version at once, even before anyone rolls back. Add the new column first, and drop the old one in a later deploy.

Small machines easily run out of RAM during a deploy. For those few minutes there are two JVMs plus PostgreSQL, so on 4 GB you have to size `-Xmx` for both. Scheduled jobs also run in both versions and need [a shared lock](https://steelreed.com/en/posts/cron-job/). WebSocket and SSE connections stay with the old worker until they close, so set `worker_shutdown_timeout` and have clients reconnect.

This setup suits one machine and a few services. If the machine fails, both versions go down with it. When that risk is no longer acceptable, add a second machine and a load balancer.

## Exercises

### Exercise 1: Find the mistakes in an AI-written systemd unit file

The AI says: "stable, restarts itself, secure". Compare it with the unit file above, find the differences, and explain what each one causes.

```ini
[Service]
User=root
ExecStart=/usr/bin/java -jar /opt/order-api/app.jar --spring.datasource.password=S3cret
Restart=always
```

::::deep[Solution to Exercise 1]
The app runs as root, so one vulnerability in the app can give an attacker the whole machine. The password sits on the command line, where anyone typing `ps aux` or `systemctl status` can read it.

There is no `[Install]` section, so `systemctl enable` has no effect and the app still won't start after a reboot. `Restart=always` also restarts the app after it exits normally; `on-failure` fits better, along with `RestartSec=5`.

The missing `SuccessExitStatus=143` is milder: a JVM that receives SIGTERM exits with code 143, so systemd records every normal stop as failed. Over time you can't tell a real failure from a normal stop.
::::

## Useful phrases for interviews

- "The unit file restarts the app on failure and starts it at boot."
- "Nginx terminates TLS; certbot renews the certificate through a systemd timer."
- "We switch the upstream to green only after the readiness check passes."
- "Rolling back takes seconds because blue is still running."
- "Every migration must be backward compatible with the live version."
