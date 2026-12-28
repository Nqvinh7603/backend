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

Keep secrets out of code and images. CI uses OIDC to get short-lived cloud access. The source of truth is Vault or a secret manager, because a Kubernetes Secret is only base64.

```mermaid
flowchart TD
  CI["CI job"] -->|"OIDC token"| CL["Cloud: minutes-long credential"]
  SM["Vault / Secrets Manager"] -->|"External Secrets"| KS["K8s Secret<br/>enable etcd encryption, RBAC"]
  KS -->|"mounted as file"| P["Pod"]
```

**3 points to say:**

1. CI uses OIDC, no long-lived keys.
2. Base64 is not encryption.
3. Leaked secret: revoke first.

## 1. A deploy job gets cloud access through OIDC

A deploy job needs permission to push an image to the cloud. An access key stored in CI works until someone revokes it. With OIDC the job asks GitHub for a signed token that names the repo and branch. The cloud checks it and returns short-lived credentials, usually valid from a few minutes to an hour.

Any secrets still in CI can be read by untrusted code. Pin third-party actions to a commit SHA, keep `permissions:` minimal, and give no secrets to jobs that run code from outsiders' PRs.

## 2. One command reads a Kubernetes Secret

```bash
kubectl get secret db -o jsonpath='{.data.password}' | base64 -d
```

Anyone allowed to read Secrets in the namespace can run this. So restrict access with RBAC, and turn on etcd encryption so that someone holding a copy of etcd can't read the values.

Keep the original in Vault or the cloud's secret manager, which has access logs and rotation, and let External Secrets sync it into the cluster. Mount secrets into pods as files. Environment variables easily end up in logs when an app dumps its config, and they can't change while the container is running.

## 3. Handling an API key pushed to `main`

1. Revoke the key and issue a new one now. Bots scanning public GitHub can find it within minutes.
2. Check the access logs to see whether it was used.
3. Only then remove it from Git history. Clones and forks still have it.

## Follow-up questions

- **How do you rotate a DB password without downtime?** Keep two credentials valid, move the app to the new one, then disable the old one.
- **How does Spring Boot read secrets mounted as files?** `spring.config.import=configtree:/etc/secrets/`.
- **Trap:** Many people force push the commit away and call it done. The key still works, so anyone who already copied it can keep using it.
