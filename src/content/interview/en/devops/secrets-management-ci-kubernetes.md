---
title: "How do you manage secrets in CI/CD and Kubernetes? What do you do if a secret was pushed to Git?"
level: senior
access: max
order: 1030
subtopic: delivery
tier: extended
tags: [security, secrets, ci-cd, kubernetes]
posts: [ci-cd-pipeline-cho-backend, kubernetes-cho-backend-dev, git]
related: [ci-cd-pipeline-stages-spring-boot]
quiz:
  question: "You accidentally pushed a real API key to `main`. What is the first thing to do?"
  options:
    - "Rewrite Git history to remove the key, then force push"
    - "Delete the file holding the key in a new commit; that is enough"
    - "Make the repo private so nobody can see it"
    - "Revoke and rotate the key now, then check the access logs"
  answer: 3
  why: "A key that reached Git must be treated as leaked (clones, forks and caches keep it), so revoke it first and clean history later. Deleting the file or rewriting history does not invalidate the key."
  wrong:
    - "Worth doing, but later: the key still works, and clones and forks still hold it."
    - "The key remains in the commit history, where anyone can find it with `git log -p`."
    - "Whoever cloned or scanned the repo before still has the key, and the key still works."
---

## Short answer

Secrets **never live in code or images**. Pipelines use **OIDC** to get cloud access that **lasts minutes** instead of long-lived keys. A Kubernetes Secret is **just base64**, so the source of truth should be a dedicated **secret store**.

```mermaid
flowchart TD
  CI["CI job"] -->|"OIDC token"| CL["Cloud: minutes-long credential"]
  SM["Vault / Secrets Manager"] -->|"External Secrets"| KS["K8s Secret<br/>enable etcd encryption, RBAC"]
  KS -->|"mounted as file"| P["Pod"]
```




**3 points to say:**

1. CI uses OIDC, no long-lived keys.
2. K8s Secrets aren't encryption.
3. Leaked secret: revoke first.

## 1. How do you protect secrets in pipelines?

Like a building visitor pass: issued per visit and void when time's up, instead of handing out the master key.

- **OIDC**: the job asks GitHub for a signed token, and the cloud exchanges it for access **lasting minutes**, limited by repo and branch. No key left to leak.
- **Pin third-party actions by commit SHA**, not tag, since tags can be moved to malicious code.
- Minimal `permissions:`; **no secrets** for jobs running code from outsiders' PRs.

## 2. Why isn't a Kubernetes Secret enough?

- **Base64 isn't encryption**: anyone who can read Secrets in the namespace has the value.
- Improve it: turn on **encryption at rest**, strict permissions, **mount as files** instead of env vars, sync from **Vault or a cloud secret manager** (with audit and rotation).

## 3. Pushed a secret to `main` by mistake?

1. **Revoke it and issue a new one now**: bots scan public GitHub within minutes.
2. Check **access logs** to see whether it was used.
3. Only then clean Git history; clones and forks still hold copies.

## Follow-up questions

- **Rotating a DB password without downtime?** Keep two valid passwords for a while.
- **Spring Boot reading mounted secret files?** `spring.config.import=configtree:/etc/secrets/`.
- **Trap:** "Deleting the commit with the secret is enough." A key that reached Git must be treated as leaked and replaced.
