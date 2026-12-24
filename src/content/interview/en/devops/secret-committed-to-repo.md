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

Treat the secret as **leaked**: **rotate it now**, then clean up the code. From then on secrets reach the app only through **environment variables** or a secret manager; the repo keeps only variable names.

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

## 1. Configuration through environment variables

Like leaving the key with the security desk: the manual says "get the key from security", it doesn't tape the key inside.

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

Also commit a `.env.example` with only the variable names so newcomers know what to set.

## 2. Stop it at the source

- `.gitignore` covers `.env`, `*.pem`, `application-local.yml`.
- Scan for secrets before they land: gitleaks in pre-commit and CI, plus GitHub push protection.
- A separate password per environment, with minimal privileges.

## Follow-up questions

- **Do you rewrite history?** You can with `git filter-repo`, but it's only cleanup; the real protection is the rotated password.
- **"Works on my machine"?** Usually a local `.env` or config other machines lack; `.env.example` and Compose let anyone rebuild the setup.
- **Trap:** "The repo is private, so secrets are fine." Everyone with read access, CI logs or a copy sees them, and repos get made public by mistake.
