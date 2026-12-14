---
status: hidden
title: "Deploy Spring Boot to a Linux VPS: systemd, Nginx HTTPS and blue-green rollback"
description: "Ship a Spring Boot service to one Ubuntu 24.04 VPS without Kubernetes: run it under systemd, put Nginx with Let's Encrypt in front for HTTPS, then move to blue-green with Docker Compose for deploys that drop no requests and roll back in seconds."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [deployment, linux, systemd, nginx, blue-green, docker-compose]
---

:::summary
```mermaid
flowchart TD
  U["Users over HTTPS"] --> N["Nginx :443, Let's Encrypt cert"]
  N --> B["blue :8081, live version"]
  N -.-> G["green :8082, new version"]
  B --> D["PostgreSQL"]
  G --> D
```

- Step 1: the app runs under **systemd** as its own user, restarting on crashes and after reboots.
- Step 2: **Nginx** owns ports 80/443, **certbot** issues and renews certificates, the app listens on `127.0.0.1` only.
- Step 3: **blue-green**: the new version runs next to the old one; once healthy, switch the upstream and `reload` Nginx.
- Rollback is switching the upstream back to the old version, still running: seconds, no rebuild.
- Migrations must work with both versions, because both share the database.

**Read on if:** you deploy with `scp app.jar` and `nohup java -jar &`, and every deploy means tens of seconds of blank pages.
:::

## 1. The problem

The service runs with `nohup java -jar` on a 4 GB VPS. Every deploy: kill the old one, start the new one, users see 502 for 40 seconds. Last night the server rebooted, the app never came back, and nobody noticed until 8 a.m.

## 2. Key idea

Go in three steps, each fixing one pain. Like opening a shop: first someone permanently minding it (systemd), then a proper door and lock (Nginx + HTTPS), and finally changing shifts without closing (blue-green).

| Step | Fixes | Tools |
| --- | --- | --- |
| Run as a service | dies unnoticed, gone after reboot | systemd unit, `journalctl -u` |
| HTTPS front door | TLS, expired certs, exposed port 8080 | Nginx, certbot, ufw |
| Deploys without dropped requests | 502 on every deploy, slow rollback | Docker Compose, Nginx upstream |

### 2.1 What matters in steps 1 and 2?

- The unit has `User=app`, `Restart=on-failure`, and an `EnvironmentFile=` with mode 600.
- `sudo certbot --nginx -d api.example.com` writes the 443 config and the 80 → 443 redirect; keep port 80 open for renewals.
- The app listens on `127.0.0.1`; the firewall opens only 22, 80, 443.

### 2.2 When does blue-green on one box fit?

| Use when | Don't use when |
| --- | --- |
| one VPS, a few services, deploys during the day | not enough RAM for two copies at once |
| rollback must take seconds | you need many machines or autoscaling: use a load balancer or Kubernetes |
| migrations follow expand → contract | a release renames or drops columns in place |

### 2.3 What breaks in production?

- **The box runs out of RAM during a deploy**: blue and green run at the same time. Size `-Xmx` for two copies, and stop the old one only after the new one has been stable for a few minutes: until then it is your rollback.
- **The old version still serves after the switch**: long-lived connections (WebSocket, SSE) stay on the old Nginx workers until they close. Set `worker_shutdown_timeout` and make clients reconnect.
- **Rollback brings errors back**: the new version already wrote data the old code can't read. Expand → contract covers data, not only schema.

## 3. The deploy script

Compose has two services, `blue` (`127.0.0.1:8081`) and `green` (`127.0.0.1:8082`), both `image: registry.example.com/order-api:${TAG}`. Nginx has `upstream app { include /etc/nginx/upstream-app.conf; }`.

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
sudo nginx -t && sudo systemctl reload nginx                # switch traffic, no dropped requests
echo "$NEXT" > live
# rollback: write $LIVE's port back into the upstream, reload Nginx
```

`/actuator/health/readiness` is on by default in Spring Boot 4; on Boot 3 outside Kubernetes set `management.endpoint.health.probes.enabled=true`, or the script waits 60 seconds and gives up. Other platforms: a Go or Node.js app works the same; only the health check path changes.

## 4. Working with AI

**Delegate to AI:** drafting the unit file, `compose.yaml`, the deploy script and the Nginx config from your description.

**Check yourself:**

- [ ] The unit does not run as root; secrets live in an `EnvironmentFile` with mode 600.
- [ ] Container ports bind to `127.0.0.1:`, never `0.0.0.0` (Docker bypasses ufw).
- [ ] The script has `set -euo pipefail` and stops, keeping the old version, if the health check fails.
- [ ] `nginx -t` runs before `reload`; `certbot renew --dry-run` succeeds.
- [ ] Both copies' `-Xmx` plus Postgres still fit in the machine's RAM.

## 5. Exercises

### Exercise 1: Review an AI-written unit file

The AI says: "stable, restarts itself, secure". Find the problems.

```ini
[Service]
User=root
ExecStart=/usr/bin/java -jar /opt/order-api/app.jar --spring.datasource.password=S3cret
Restart=always
```

::::deep[Solution to Exercise 1]
- `User=root`: any app vulnerability becomes root on the box; create an `app` user.
- The password sits in `ExecStart`: anyone running `ps aux` or `systemctl status` sees it; move it to an `EnvironmentFile` with mode 600.
- No `[Install]` with `WantedBy=multi-user.target`: `enable` does nothing, so after a reboot the app stays down.
- `Restart=always` also restarts after a clean exit; `on-failure` fits better, plus `RestartSec=5` (`systemctl stop` never triggers a restart either way).
- No `SuccessExitStatus=143`: the JVM exits with 143 on SIGTERM, so systemd records every normal stop as failed.
::::

## Summary

- systemd replaces `nohup`: own user, `Restart=on-failure`, `enable`, logs via `journalctl -u`.
- Nginx + certbot handle HTTPS; port 80 stays open for renewals and the redirect.
- Blue-green: start the new version next to the old, health-check, switch the upstream, `reload`.
- Rollback is switching the upstream back; migrations must be backward compatible.

Further reading: [GitLab CI for Spring Boot](/en/posts/gitlab-ci-cho-spring-boot).

## Useful phrases for interviews

- "The unit file restarts the app on failure and starts it at boot."
- "Nginx terminates TLS; certbot renews the certificate through a systemd timer."
- "We switch the upstream to green only after the readiness check passes."
- "Rolling back takes seconds because blue is still running."
- "Every migration must be backward compatible with the live version."

---

Self-compiled notes from official documentation and hands-on practice.
