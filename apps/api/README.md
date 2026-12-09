# api — Spring Boot 4.2 / Java 25 backend for steelreed.com

Same-origin BFF behind the Next.js `/api/*` proxy: Google or email + password sign-in (HttpOnly `SESSION` cookie in Postgres), progress sync, RBAC admin, contributions, mail outbox, runnable Java exercises (`coderun`: queue + grading; execution in `apps/runner` + `apps/sandbox`, design in `apps/runner/README.md`). Layout `<feature>.{web,application,domain,persistence}` (auth, credentials, mail, rbac, user, invite, settings, audit, progress, contribution, coderun) + `shared`, enforced by `ArchitectureTest`.

**Modules (Spring Modulith):**
- **Modules:** every top-level feature package is an application module, and `shared` is open.
- **Module API:** what a module offers the others is its `application` / `domain` package, marked `@NamedInterface` in `package-info.java`. `ModularityTest` fails on any other cross-module reference or cycle. `ArchitectureTest` still checks the layers inside each module.
- **Diagrams:** C4/PlantUML module diagrams and canvases are in `docs/modules/`. `ModularityTest` regenerates them; commit the changes.
- **Events between modules** are recorded in `event_publication` (Flyway V16), in the same transaction as the change that raised them. A publication is deleted once its listener commits, and republished on restart if it never did.
  - `invite.domain.InviteAccepted` → the Pro module grants the bundled Pro period. This runs synchronously after the commit, so the member sees Pro in the sign-in response. invite no longer depends on pro.
  - `pro.domain.ProOrderClaimed` / `ProOrderPaid` → admin notice and "payment received" mail. These run async after the commit (`@ApplicationModuleListener`).
  - Tests call `awaitEvents()` (also inside `deliverMail()`) before reading the outbox.

**Resilience and cache:** Spring Framework 7 native (`@EnableResilientMethods` in `shared.config.ResilienceConfig`), no Resilience4j. The mail and CDN outboxes already give durable retries with backoff, so only a short in-call retry for transient I/O and a concurrency cap were missing.
- **SMTP** (`MailTransport.send`): `@Retryable(MailSendException, 2 retries, 0.5 s ×2)` and `@ConcurrencyLimit(2)`.
- **Cloudflare purge:** `@Retryable(ResourceAccessException, 2 retries, 1 s ×2)` and `@ConcurrencyLimit(1)`. API errors are not retried.
- **Turnstile siteverify:** a `RetryTemplate` with 1 retry after 200 ms on network errors only, reusing the same idempotency key, so login stays fast and fail-closed.
- **Cache:** Caffeine (`spring.cache`, max 100 entries, 60 s TTL, stats exposed in Prometheus). It holds only the public price list `GET /api/pro/plans` (`PaymentService.publicOffers`). Plan and promo edits and order confirmations (admin or webhook) evict it. Checkout prices are always computed live. Sessions, roles and entitlements are never cached.

**Code conventions:**
- **Values are records:** DTOs, domain values and response bodies are Java records, never `@Data`/`@Value` (`lombok.config` turns those, and `@EqualsAndHashCode`, into compile errors).
- **Lombok** only removes boilerplate around beans and entities:
  - `@RequiredArgsConstructor` for constructor injection. Package-private beans use `access = AccessLevel.PACKAGE`, so nothing becomes more visible. A constructor with logic or annotated parameters stays hand-written.
  - `@Slf4j` (field `log`) for loggers.
  - `@NoArgsConstructor(access = PROTECTED)` for the constructor JPA needs.
  - `@Getter` only where a mapper reads the entity. The entity class stays package-private.
- **MapStruct** (`*Mapper` interfaces, Spring beans, `unmappedTargetPolicy=ERROR`) maps when there is real mapping: nested sources, renamed fields, or entity → domain. It lives in the layer that uses it: `pro.web.AdminProMapper`, `user.web.AdminUserMapper`, `idetoken.web.IdeTokenMapper`, `user.persistence.AppUserEntityMapper`. Two- or three-field bodies keep a static `of(...)`, which reads better.
- **Annotation processors** are listed in `maven-compiler-plugin` (JDK 23+ no longer discovers them on the classpath): Lombok first, then the binding, then MapStruct.

**Run locally:** Postgres on :5432 (db/user/pass `backend`), then `GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… mvn spring-boot:run -Dspring-boot.run.profiles=local` (plain logs, public `/api/docs`). `mvn spring-boot:test-run` uses a throwaway Testcontainers Postgres instead.
**Test:** two sets. `./mvnw test` = fast set (unit, `ArchitectureTest`, `ModularityTest`, exercise catalog; no Docker), what pull requests run. `./mvnw verify -Pintegration` = everything, also every `@Tag("integration")` class (all subclasses of `IntegrationTestSupport`: full app + Testcontainers Postgres); main runs this before it deploys. A new test that needs the app context or the database extends `IntegrationTestSupport`, so it lands in the full set by itself. Tests run in 2 JVMs locally (`-Dtest.forks=1` for one; CI on 2 vCPU runs 1 with `-XX:TieredStopAtLevel=1 -XX:+UseSerialGC`, which measured fastest there); each JVM has one Postgres container and each Spring context its own fresh database on it (`TestcontainersConfiguration`). Docker on a non-default socket: set `DOCKER_HOST` and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Optional pre-push hook with the fast checks: `git config core.hooksPath .githooks`. **Image:** `docker build -t sob-api apps/api`.
**Ops:** health `GET /api/actuator/health`; metrics `GET /api/actuator/prometheus` (direct from the host / docker network, or `Authorization: Bearer $METRICS_TOKEN`); OpenAPI `GET /api/docs` and `/api/docs/openapi.json` (ADMIN/OWNER). Logs are ECS JSON with `requestId` (from `X-Request-Id`, echoed back). Scheduled jobs use ShedLock, so several replicas are safe.

| Env var | Default | Purpose |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | — | Postgres (JDBC URL); Flyway uses the same values on its own connection |
| `DB_POOL_SIZE` | `5` | Hikari max connections (1 vCPU box: ~2×cores+1) |
| `DB_STATEMENT_TIMEOUT` | `5s` | server-side `statement_timeout` for the app pool |
| `APP_BASE_URL` | — | public origin, e.g. `https://steelreed.com` (links, CORS, OAuth redirect) |
| `COOKIE_SECURE` | `true` | Secure flag on cookies; also enables HSTS |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | OAuth client; redirect URI `${APP_BASE_URL}/api/auth/oauth2/code/google` |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | empty | GitHub OAuth app (sign-in + "Connect GitHub"); callback `${APP_BASE_URL}/api/auth/oauth2/code/github`. Either blank = no `github` registration and no button |
| `OWNER_EMAILS` | empty | comma list; a verified login with one of them becomes OWNER |
| `MAIL_HOST`, `MAIL_PORT` | `smtp.gmail.com`, `587` | SMTP with STARTTLS |
| `MAIL_USERNAME`, `MAIL_PASSWORD` | empty | SMTP login and From address (Gmail: app password) |
| `MAIL_POLL_INTERVAL` | `5s` | outbox poll interval |
| `MAIL_BULK_DAILY_CAP` | `400` | newsletter mails per rolling 24h (Gmail allows ~500/day in all); over the cap they wait, never fail |
| `REENGAGE_ENABLED` | `true` | one-time email to verified non-Pro members inactive since sign-up (08:00–21:00 Vietnam time) |
| `REENGAGE_INACTIVE_DAYS` | `3` | days since sign-up and since the last activity |
| `REENGAGE_HOURLY_CAP` | `50` | re-engagement mails per rolling hour; also kept inside what is left of `MAIL_BULK_DAILY_CAP` |
| `NEWSLETTER_SECRET` | empty | HMAC key of unsubscribe links; empty = derived from `GOOGLE_CLIENT_SECRET` (rotating it invalidates links already sent) |
| `METRICS_TOKEN` | empty | bearer for scraping Prometheus through the proxy |
| `API_DOCS_ENABLED`, `API_DOCS_PUBLIC` | `true`, `false` | serve OpenAPI; skip the ADMIN/OWNER check (local only) |
| `LOG_FORMAT` | `ecs` | structured console logs (`ecs`, `logstash`, `gelf`; empty = plain text); with tracing each line carries `trace.id` / `span.id` |
| `TRACING_SAMPLING_PROBABILITY` | `0.1` | share of requests traced (OpenTelemetry via Micrometer Tracing; tests use `1.0`) |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | empty | OTLP collector, e.g. `http://otel-collector:4318`. Empty = spans are never exported (ids still in the logs). Other `OTEL_*` variables are mapped too |
| `OTLP_METRICS_EXPORT_ENABLED` | `false` | also push metrics over OTLP (Prometheus scraping stays the default) |
| `CODE_RUNS_PER_MINUTE`, `CODE_RUNS_PER_DAY`, `CODE_MAX_QUEUED` | `10`, `200`, `20` | code runner limits, checked in Postgres (hold across replicas); over them 429 + `Retry-After` |
| `MAX_REQUEST_BODY` | `64KB` | body limit (progress has its own 512 KB limit) |
| `SHUTDOWN_TIMEOUT` | `20s` | graceful shutdown window |
| `ADMIN_NOTIFY_EMAIL` | `contact@steelreed.com` | receives Pro requests, "I've paid" notices and the hourly Pro digest |
| `PRO_DAILY_LIMIT` | `60` | distinct full Pro answers per member per local day (Asia/Ho_Chi_Minh) |
| `PRO_HASH_SECRET` | empty | HMAC key of IP / user-agent / session hashes in the view log; empty = derived from `CONTENT_TOKEN` |
| `VIETQR_BASE_PAYLOAD` | empty | the owner's static VietQR string (EMVCo, tag 38 with NAPAS GUID `A000000727`); empty or invalid = checkout closed. Never commit it |
| `VIETQR_ACCOUNT_NAME` | `NGUYEN QUANG VINH` | account holder shown next to the QR |
| `PAYMENT_WEBHOOK_ENABLED`, `PAYMENT_WEBHOOK_SECRET` | `false`, empty | bank-feed webhook (see Pro below) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | empty (local profile: Cloudflare test keys) | Cloudflare Turnstile on login / signup / forgot / resend. Both set = widget shown (site key served by `GET /api/auth/turnstile`) and every token checked at siteverify; either empty = off. Never commit the secret |
| `TURNSTILE_HOSTNAMES` | empty = host of `APP_BASE_URL` | comma list of hostnames a token may come from |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=70 -XX:+UseSerialGC -Xss512k` | set in the image |

Further tunables (login and mail limits, outbox batch/attempts) live under `app.*` in `application.yml` as validated `@ConfigurationProperties` records.

**Turnstile (bot check):** the four password endpoints take `turnstileToken` in the JSON body and check it before touching any account or login counter (`TurnstileVerifier`: `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` with secret, token, `remoteip` from `CF-Connecting-IP`, an `idempotency_key`; 2 s connect / 3 s read). It must return `success`, a hostname from `TURNSTILE_HOSTNAMES` and the form's action (`login`, `signup`, `forgot_password`, `resend_verification`). Missing token → 400 `turnstile_required`; refused, spent, other hostname or action → 400 `turnstile_failed`; Cloudflare unreachable, 5xx or our secret refused → 503 `turnstile_unavailable` + `Retry-After: 10` (**fail-closed** for all four: a Cloudflare outage blocks password sign-in, Google sign-in still works). Cloudflare's test secrets answer with hostname `example.com` and no action; only for those exact secrets both checks are relaxed.
**Mail:** every email is rendered by Thymeleaf from `templates/mail/` (shared layout, copy in `mail/messages{,_en}.properties`), HTML + text, through the `mail_outbox` table. `MailComposerTest` writes previews to `src/test/resources/mail-preview/` (gitignored). Email images live in the web app's `public/email/` (`node scripts/build-email-assets.mjs`).
**Admin overview:** `GET /api/admin/summary` (any of `members.approve`, `comments.moderate`, `contributions.review`, `users.read`): pending counts for the section badges and a few key numbers in one indexed query, cached 30 s per replica; numbers the caller may not see are `null`.
**Newsletter:** `newsletter.send` → `GET /api/admin/newsletter/{summary,campaigns}`, `POST /api/admin/newsletter/{preview,send}`; `PUT /api/me/preferences`; public token links `POST /api/newsletter/{unsubscribe,resubscribe}?token=` (RFC 8058 one-click, no CSRF).

**Pro:** tier = MEMBER, or PRO with an active `entitlement` (MANUAL / INVITE / PAYMENT); `members.approve` or `content.manage` bypass. `GET /api/auth/session` returns `{tier, bypass}` (the web proxy picks full vs preview page); `/api/me` adds `tier, bypass, proExpiresAt, proSource`. `EntitlementService.grant(...)` is the one seam that gives Pro; payments call `grantPayment` (stacks after the current period). Member: `GET /api/pro/status`, `POST/DELETE /api/pro/requests[/current]`, `POST /api/pro/orders`, `GET /api/pro/orders/current`, `POST /api/pro/orders/{code}/{claim,cancel}`. Admin (`members.approve`, rank rules): `/api/admin/pro/{requests,members,grants,users/{id}/revoke,users/{id}/views,alerts,orders,plans,promo}`. The proxy counts full Pro answers through `POST /api/internal/pro/views` (CONTENT_TOKEN + the reader's cookie): 200, 403 `pro_required`, 429 `daily_limit` with `resetAt`. View rows are kept 90 days; alerts (limit hit, many countries / sessions, bursts) go to the admin tab and an hourly digest mail.
**Payments (VietQR, manual):** an order gets a memo code (`SR` + 5 chars), a fixed amount (promo price while the promo is active and under its cap of confirmed orders) and a dynamic QR built from `VIETQR_BASE_PAYLOAD` (01=12, 54 amount, 62/08 memo, CRC16-CCITT recomputed); it expires after 24 h. The member taps "I've paid", the admin confirms in the Pro tab (idempotent). **Automatic reconciliation** (SePay, Casso or any bank feed on the receiving account): set `PAYMENT_WEBHOOK_ENABLED=true` and `PAYMENT_WEBHOOK_SECRET`, point the provider (or a tiny adapter mapping its payload) at `POST /api/payments/webhook` with body `{"memo","amountVnd","providerRef"}` and header `X-Signature: hex(HMAC-SHA256(secret, raw body))`. The open order whose code appears in the memo and whose amount matches exactly is confirmed (`PaymentConfirmation`); a repeated `providerRef` is a no-op; anything else is logged as unmatched for an admin.
