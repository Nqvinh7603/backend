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

## Let systemd look after the app

Start with last night. Ubuntu comes with systemd, the program that starts and watches the services on the machine. You describe the app in a file called a unit file:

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

## Put Nginx at the door

The app is exposing port 8080 to the Internet without HTTPS. Put Nginx in front to hold ports 80 and 443, and have the app listen on `127.0.0.1` only. Point your domain at the machine and run `sudo certbot --nginx -d api.example.com`; certbot gets the certificate, edits the Nginx config and redirects HTTP to HTTPS for you. Leave port 80 open, because every renewal needs it. Try `certbot renew --dry-run` today rather than finding out on the day the certificate expires.

The firewall opens only 22, 80 and 443. If the app runs in Docker there is one more thing to watch: `ports: "8081:8080"` opens the port to the outside and goes around ufw altogether. Write `127.0.0.1:8081:8080`.

## Two versions side by side, one reload to switch

That leaves the 40 seconds of 502 on every deploy. They come from the gap between the old version stopping and the new one being ready, so don't be in a hurry to stop the old one.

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
# rollback: write $LIVE's port back into the upstream, reload Nginx
```

`reload` cuts nobody off: the old Nginx workers finish the requests they hold before they go, and new workers take customers with the new config. If the new version isn't healthy after 60 seconds the script stops, and customers stay on the old one without noticing.

Don't fold it into one line as `nginx -t && systemctl reload nginx`. With `set -e`, bash carries on when the left side of `&&` fails, the `live` file is written wrongly, and the next deploy replaces the very version that is serving customers.

`/actuator/health/readiness` is there by default since Spring Boot 4. On Boot 3 outside Kubernetes, turn on `management.endpoint.health.probes.enabled=true`.

## Before you stop the old version

While the old version is running you have a way back, so leave it up for another 5 to 10 minutes. To return, write the old port into the upstream file and reload.

That way back only works if the database still suits the old code. Both versions share one PostgreSQL, so a migration that renames or drops a column in the same deploy breaks the old version at once, even before anyone rolls back. Add first, remove in a later deploy.

RAM is what small machines trip over most. For those few minutes there are two JVMs plus PostgreSQL, and on 4 GB you have to size `-Xmx` for both. Scheduled jobs also run in both versions and need [a shared lock](https://steelreed.com/en/posts/cron-job/). WebSocket and SSE connections stay with the old worker until they close, so set `worker_shutdown_timeout` and have clients reconnect.

This setup does well with one machine and a few services. If the machine dies, both versions die with it, and when that is no longer acceptable it is time for a second machine and a load balancer.

## Exercises

### Exercise 1: Review an AI-written unit file

The AI says: "stable, restarts itself, secure". Put it next to the unit file above, find the differences, and say what trouble each one causes.

```ini
[Service]
User=root
ExecStart=/usr/bin/java -jar /opt/order-api/app.jar --spring.datasource.password=S3cret
Restart=always
```

::::deep[Solution to Exercise 1]
The app runs as root, so one hole in the app costs you the whole machine. The password sits on the command line, where anyone typing `ps aux` or `systemctl status` can read it.

There is no `[Install]` section, so `systemctl enable` does nothing and last night will happen again. `Restart=always` also restarts the app after it exits normally; `on-failure` fits better, along with `RestartSec=5`.

The missing `SuccessExitStatus=143` is milder: a JVM that receives SIGTERM exits with code 143, so systemd records every normal stop as failed. After a while nobody believes a failed status any more.
::::

## Useful phrases for interviews

- "The unit file restarts the app on failure and starts it at boot."
- "Nginx terminates TLS; certbot renews the certificate through a systemd timer."
- "We switch the upstream to green only after the readiness check passes."
- "Rolling back takes seconds because blue is still running."
- "Every migration must be backward compatible with the live version."
