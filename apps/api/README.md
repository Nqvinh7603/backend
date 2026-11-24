# api — Spring Boot 4.2 / Java 25 backend for backend.vinhnq.com

Same-origin BFF behind the Next.js `/api/*` proxy: Google or email + password sign-in (HttpOnly `SESSION` cookie in Postgres), progress sync, RBAC admin, contributions, mail outbox. Layout `<feature>.{web,application,domain,persistence}` (auth, credentials, mail, rbac, user, invite, settings, audit, progress, contribution) + `shared`, enforced by `ArchitectureTest`.

**Run locally:** Postgres on :5432 (db/user/pass `backend`), then `GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… mvn spring-boot:run -Dspring-boot.run.profiles=local` (plain logs, public `/api/docs`). `mvn spring-boot:test-run` uses a throwaway Testcontainers Postgres instead.
**Test:** `mvn verify` (needs Docker; non-default socket: set `DOCKER_HOST` and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`). **Image:** `docker build -t sob-api apps/api`.
**Ops:** health `GET /api/actuator/health`; metrics `GET /api/actuator/prometheus` (direct from the host / docker network, or `Authorization: Bearer $METRICS_TOKEN`); OpenAPI `GET /api/docs` and `/api/docs/openapi.json` (ADMIN/OWNER). Logs are ECS JSON with `requestId` (from `X-Request-Id`, echoed back). Scheduled jobs use ShedLock, so several replicas are safe.

| Env var | Default | Purpose |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | — | Postgres (JDBC URL); Flyway uses the same values on its own connection |
| `DB_POOL_SIZE` | `5` | Hikari max connections (1 vCPU box: ~2×cores+1) |
| `DB_STATEMENT_TIMEOUT` | `5s` | server-side `statement_timeout` for the app pool |
| `APP_BASE_URL` | — | public origin, e.g. `https://backend.vinhnq.com` (links, CORS, OAuth redirect) |
| `COOKIE_SECURE` | `true` | Secure flag on cookies; also enables HSTS |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | OAuth client; redirect URI `${APP_BASE_URL}/api/auth/oauth2/code/google` |
| `OWNER_EMAILS` | empty | comma list; a verified login with one of them becomes OWNER |
| `MAIL_HOST`, `MAIL_PORT` | `smtp.gmail.com`, `587` | SMTP with STARTTLS |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | empty | SMTP login and From address (Gmail: app password) |
| `MAIL_POLL_INTERVAL` | `5s` | outbox poll interval |
| `METRICS_TOKEN` | empty | bearer for scraping Prometheus through the proxy |
| `API_DOCS_ENABLED`, `API_DOCS_PUBLIC` | `true`, `false` | serve OpenAPI; skip the ADMIN/OWNER check (local only) |
| `LOG_FORMAT` | `ecs` | structured console logs (`ecs`, `logstash`, `gelf`; empty = plain text) |
| `MAX_REQUEST_BODY` | `64KB` | body limit (progress has its own 512 KB limit) |
| `SHUTDOWN_TIMEOUT` | `20s` | graceful shutdown window |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -Xss512k` | set in the image |

Further tunables (login and mail limits, outbox batch/attempts) live under `app.*` in `application.yml` as validated `@ConfigurationProperties` records.
