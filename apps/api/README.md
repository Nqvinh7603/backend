# api — Spring Boot 4.2 / Java 25: Google sign-in (BFF session) + progress sync for backend.vinhnq.com
Env: `DB_URL` `DB_USER` `DB_PASSWORD` `GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` `APP_BASE_URL` (public origin, e.g. `https://backend.vinhnq.com`), `COOKIE_SECURE` (default `true`), `OWNER_EMAILS` (comma list, case-insensitive; a verified Google login with one of them is made OWNER on every login).
Google OAuth redirect URI to register: `${APP_BASE_URL}/api/auth/oauth2/code/google` (whole flow lives under `/api`, proxied by Next.js).
Run locally (Postgres on :5432 db/user/pass `backend`, Next.js on :3000): `GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=… mvn spring-boot:run -Dspring-boot.run.profiles=local`
Run with a throwaway Testcontainers Postgres instead: `mvn spring-boot:test-run -Dspring-boot.run.profiles=local` (needs Docker).
Test: `mvn verify` (Testcontainers needs Docker; for a non-default socket set `DOCKER_HOST`, e.g. `unix://$HOME/.kiri/run/docker.sock`, and `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`).
Docker: `docker build -t api .` → `docker run -p 8080:8080 --env-file .env api`; health: `GET /api/actuator/health`.
Endpoints: auth `GET /api/auth/login[?invite=]`, `POST /api/auth/logout`; `GET /api/me`; `GET|PUT /api/progress`; `POST /api/contributions`, `GET /api/contributions/mine`; public `GET /api/invites/{token}`, `GET /api/questions?postSlug=&locale=`; ADMIN/OWNER `/api/admin/{users,invites,settings,audit}`; EDITOR+ `/api/admin/contributions`. Unsafe methods need header `X-XSRF-TOKEN` = cookie `XSRF-TOKEN`.
Layout: `<feature>.{web,application,domain,persistence}` for auth/user/invite/settings/audit/progress/contribution + `shared`; enforced by `ArchitectureTest` (ArchUnit).
Java 25 is required; Maven must run on it (`JAVA_HOME` → a JDK 25).
