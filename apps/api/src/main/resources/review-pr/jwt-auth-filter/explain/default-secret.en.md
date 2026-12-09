# A real signing secret committed as the default

`${JWT_SECRET:shop-api-jwt-secret-...}` puts a working signing key in git. If an environment forgets `JWT_SECRET` (a new staging, a renamed variable in the Helm chart), the app starts happily with this public value instead of failing. Anyone who has read the repository, including former staff or a leaked fork, can then sign a valid admin token. The value also stays in git history after you remove it.

Fix: no default in `application.yml`; keep `${JWT_SECRET}` so a missing secret stops startup. Put the local value in `application-local.yml` (git-ignored) or a `.env` file, and load production secrets from the secret manager. Since this value is now public, never use it anywhere.
