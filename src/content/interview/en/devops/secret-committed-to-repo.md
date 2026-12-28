---
status: hidden
title: "You committed the database password to the repo: what do you do, and how do you configure through environment variables so it doesn't happen again?"
level: junior
access: pro
order: 930
subtopic: delivery
tags: [secrets, git, environment-variables, spring-boot, docker-compose]
posts: [twelve-factor-app, docker-cho-spring-boot]
related: [twelve-factor-app-spring-boot, secrets-management-ci-kubernetes, docker-compose-when-to-use]
quiz:
  question: "The production DB password was pushed to the repo two hours ago. What do you do first?"
  options:
    - "Delete the line and commit again"
    - "Rewrite Git history and force push"
    - "Change the DB password now and treat it as leaked"
    - "Make the repo private"
  answer: 2
  why: "Anyone who cloned or forked it, or a bot scanning repos, may already hold a copy; removing it from Git takes nothing back. Rotate the password first, then clean up code and history."
  wrong:
    - "The password stays in the commit history, where anyone with the repo can find it with `git log -p`."
    - "Worth doing, but later: it cannot take back copies cloned, forked or scraped by bots in the past 2 hours."
    - "It only stops new viewers; whoever copied the password earlier can still log in to the DB."
---

## Short answer

Treat the password as leaked: change it now, then clean up the code. From then on secrets reach the app only through environment variables or a secret manager, and the repo keeps only variable names.

```mermaid
flowchart TD
  L["Secret in the repo"] --> R["1. Rotate password, revoke keys"]
  R --> C["2. Code reads environment variables"]
  C --> H["3. Clean history if needed"]
  H --> S["4. Secret scanning in CI"]
```

**3 points to say:**

1. Rotate first, clean up second.
2. Deleting a commit doesn't recall existing clones.
3. The repo holds names, not values.

## 1. Change the database password before cleaning up Git

Commit a deletion of that line and `git log -p` still prints it. Rewriting history and force pushing won't take back what a colleague cloned or a bot scraped. So the first job is in the database: set a new password, update the place the app reads it from, restart the app. Then look through the DB login logs for sessions you don't recognise.

## 2. Moving the password to an environment variable

The committed file keeps only placeholders with variable names, and Spring fills them in at startup:

```yaml
# application.yml (committed)
spring.datasource:
  url: ${DB_URL}
  password: ${DB_PASSWORD}
```

```yaml
# compose.yaml: values come from .env (listed in .gitignore)
services:
  api:
    image: shop-api
    env_file: .env
```

Also commit a `.env.example` with only the names, so whoever clones the repo knows what to set. Give each environment its own password with just enough privileges; a leak in dev then leaves prod alone.

## 3. Blocking secrets with gitleaks and push protection

Put `.env`, `*.pem` and `application-local.yml` in `.gitignore`. Run gitleaks in pre-commit and again in CI, since a local hook can be skipped with `--no-verify`. On GitHub, turn on push protection to stop the secret types it recognises at push time.

## Follow-up questions

- **Do you need to rewrite history?** You can, with `git filter-repo`, but that is cleanup. What protects you is the changed password.
- **Why does the app run on one machine only?** That machine usually has a `.env` or local config the others lack; compare with `.env.example`.
- **Trap:** Keeping secrets in the repo because it is private. Everyone with read access sees them, and one wrong switch to public exposes the lot.
