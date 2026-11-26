# api — Spring Boot 4.2 / Java 25 backend for steelreed.com

Same-origin BFF behind the Next.js `/api/*` proxy: Google or email + password sign-in (HttpOnly `SESSION` cookie in Postgres), progress sync, RBAC admin, contributions, mail outbox, runnable Java exercises (`coderun`: queue + grading; execution in `apps/runner` + `apps/sandbox`, design in `apps/runner/README.md`). Layout `<feature>.{web,application,domain,persistence}` (auth, credentials, mail, rbac, user, invite, settings, audit, progress, contribution, coderun) + `shared`, enforced by `ArchitectureTest`.

**Run locally:** Postgres on :5432 (db/user/pass `backend`), then `GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… mvn spring-boot:run -Dspring-boot.run.profiles=local` (plain logs, public `/api/docs`). `mvn spring-boot:test-run` uses a throwaway Testcontainers Postgres instead.
**Test:** `mvn verify` (needs Docker; non-default socket: set `DOCKER_HOST` and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`). **Image:** `docker build -t sob-api apps/api`.
**Ops:** health `GET /api/actuator/health`; metrics `GET /api/actuator/prometheus` (direct from the host / docker network, or `Authorization: Bearer $METRICS_TOKEN`); OpenAPI `GET /api/docs` and `/api/docs/openapi.json` (ADMIN/OWNER). Logs are ECS JSON with `requestId` (from `X-Request-Id`, echoed back). Scheduled jobs use ShedLock, so several replicas are safe.

| Env var | Default | Purpose |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | — | Postgres (JDBC URL); Flyway uses the same values on its own connection |
| `DB_POOL_SIZE` | `5` | Hikari max connections (1 vCPU box: ~2×cores+1) |
| `DB_STATEMENT_TIMEOUT` | `5s` | server-side `statement_timeout` for the app pool |
| `APP_BASE_URL` | — | public origin, e.g. `https://steelreed.com` (links, CORS, OAuth redirect) |
| `COOKIE_SECURE` | `true` | Secure flag on cookies; also enables HSTS |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | OAuth client; redirect URI `${APP_BASE_URL}/api/auth/oauth2/code/google` |
| `OWNER_EMAILS` | empty | comma list; a verified login with one of them becomes OWNER |
| `MAIL_HOST`, `MAIL_PORT` | `smtp.gmail.com`, `587` | SMTP with STARTTLS |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | empty | SMTP login and From address (Gmail: app password) |
| `MAIL_POLL_INTERVAL` | `5s` | outbox poll interval |
| `MAIL_BULK_DAILY_CAP` | `400` | newsletter mails per rolling 24h (Gmail allows ~500/day in all); over the cap they wait, never fail |
| `NEWSLETTER_SECRET` | empty | HMAC key of unsubscribe links; empty = derived from `GOOGLE_CLIENT_SECRET` (rotating it invalidates links already sent) |
| `METRICS_TOKEN` | empty | bearer for scraping Prometheus through the proxy |
| `API_DOCS_ENABLED`, `API_DOCS_PUBLIC` | `true`, `false` | serve OpenAPI; skip the ADMIN/OWNER check (local only) |
| `LOG_FORMAT` | `ecs` | structured console logs (`ecs`, `logstash`, `gelf`; empty = plain text) |
| `CODE_RUNS_PER_MINUTE`, `CODE_RUNS_PER_DAY`, `CODE_MAX_QUEUED` | `10`, `200`, `20` | code runner limits, checked in Postgres (hold across replicas); over them 429 + `Retry-After` |
| `MAX_REQUEST_BODY` | `64KB` | body limit (progress has its own 512 KB limit) |
| `SHUTDOWN_TIMEOUT` | `20s` | graceful shutdown window |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -Xss512k` | set in the image |

Further tunables (login and mail limits, outbox batch/attempts) live under `app.*` in `application.yml` as validated `@ConfigurationProperties` records.

**Mail:** every email is rendered by Thymeleaf from `templates/mail/` (shared layout, copy in `mail/messages{,_en}.properties`), HTML + text, through the `mail_outbox` table. `MailComposerTest` writes previews to `src/test/resources/mail-preview/` (gitignored). Email images live in the web app's `public/email/` (`node scripts/build-email-assets.mjs`).
**Newsletter:** `newsletter.send` → `GET /api/admin/newsletter/{summary,campaigns}`, `POST /api/admin/newsletter/{preview,send}`; `PUT /api/me/preferences`; public token links `POST /api/newsletter/{unsubscribe,resubscribe}?token=` (RFC 8058 one-click, no CSRF).
