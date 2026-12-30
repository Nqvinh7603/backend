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

Your service runs on a 4 GB VPS with `nohup java -jar app.jar &`. Every deploy gives customers 40 seconds of 502 pages. Last night the provider rebooted the machine, the app didn't come back, and nobody called until 8 in the morning.

## Run Spring Boot under systemd so it restarts by itself

**Let systemd run the app, and it starts again by itself after a crash or a reboot.**

systemd comes with Ubuntu and is the program that starts and watches services. You describe the app in a unit file:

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

| Task | Command |
| --- | --- |
| Start the app, now and after a reboot | `systemctl enable --now order-api` |
| Read the log | `journalctl -u order-api -f` |
| After editing the unit file | `systemctl daemon-reload`, or systemd keeps using the old one |

The database password goes in `app.env` with mode 600.

## Set up Nginx as a reverse proxy with HTTPS from certbot

**Nginx receives requests on ports 80 and 443 and passes them to the app, which listens on `127.0.0.1` only.**

1. Point your domain at the machine.
2. Run `sudo certbot --nginx -d api.example.com`. certbot gets the certificate, edits the Nginx config and redirects HTTP to HTTPS.
3. Run `certbot renew --dry-run` to check that renewal works.
4. Open only 22, 80 and 443 in the firewall. Keep port 80, because every renewal needs it.

In Docker, `ports: "8081:8080"` opens the port to the Internet even when ufw blocks it. Write `127.0.0.1:8081:8080`.

## Blue-green deploys with Docker Compose and Nginx reload

**Start the new version first, move requests over, then stop the old one, and customers see no 502. This is a blue-green deploy.**

```mermaid
flowchart TD
  U["Users over HTTPS"] --> N["Nginx :443, Let's Encrypt cert"]
  N --> B["blue :8081, live version"]
  N -.-> G["green :8082, new version"]
  B --> D["PostgreSQL"]
  G --> D
```

From this step the app runs under Docker Compose:

- `restart: unless-stopped` replaces the unit file above.
- Two services, `blue` (`127.0.0.1:8081`) and `green` (`127.0.0.1:8082`), both use `image: registry.example.com/order-api:${TAG}`.
- Nginx has `upstream app { include /etc/nginx/upstream-app.conf; }`, and the script only changes that small file.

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

- `reload` doesn't interrupt running requests: old Nginx workers finish them before they exit.
- Don't write `nginx -t && systemctl reload nginx` on one line. With `set -e`, bash carries on when the left side of `&&` fails and writes `live` wrongly, so the next deploy replaces the version serving customers.
- `/actuator/health/readiness` is there by default since Spring Boot 4. On Boot 3 outside Kubernetes, turn on `management.endpoint.health.probes.enabled=true`.

## Rollback, migrations and RAM while both versions run

**A rollback only works while the old version is still running and the database still fits the old code.**

Leave the old version up for another 5 to 10 minutes. To roll back:

1. Write the old port into the upstream file.
2. Reload Nginx.
3. Write the old version's name (`blue` or `green`) into the `live` file. If you forget, the next deploy replaces the version serving customers.

| Shared by both versions | What to do |
| --- | --- |
| PostgreSQL | Add the new column first and drop the old one in a later deploy. Renaming or dropping in the same deploy breaks the old version at once |
| RAM | On 4 GB, size `-Xmx` for both JVMs plus PostgreSQL |
| Scheduled jobs | Use [a shared lock](https://steelreed.com/en/posts/cron-job/), because jobs run in both versions |
| WebSocket and SSE connections | They stay with the old worker until they close. Set `worker_shutdown_timeout` and have clients reconnect |

This suits one machine and a few services. If the machine fails, both versions go down; when that risk is no longer acceptable, add a second machine and a load balancer.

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
