---
title: "How do you manage secrets in CI/CD and Kubernetes? What do you do if a secret was pushed to Git?"
level: senior
access: pro
order: 210
tags: [security, secrets, ci-cd, kubernetes]
posts: [ci-cd-pipeline-cho-backend, kubernetes-cho-backend-dev, git]
related: [ci-cd-pipeline-stages-spring-boot, build-once-promote-artifact]
---

## Short answer

Secrets **never live in code or images**. In pipelines: store them **per environment** (GitHub Environments with approvers), give each job least privilege, and use **OIDC** for short-lived cloud credentials instead of long-lived keys. In Kubernetes, a Secret **is only base64**, so you need etcd encryption, tight RBAC, and preferably **syncing from a secret manager** (Vault, AWS Secrets Manager) via the External Secrets Operator. If a secret gets pushed: **revoke and rotate immediately**, clean history afterwards.

## 1. How do you protect secrets in the pipeline?

- **OIDC**: the job requests a signed token from GitHub, the cloud exchanges it for credentials **living a few minutes**, scoped to repo/branch/environment. No access key left to leak.
- **Pin third-party actions by commit SHA**, not by tag (tags can be moved).
- **Minimal** `permissions:` (`contents: read`).
- **Never pass secrets** to jobs running code from fork PRs.
- Separate the **build** job (no secrets) from the **deploy** job (secrets, requires approval).
- Secrets are **masked** in logs, but masking doesn't stop malicious code deliberately sending them out.

## 2. Why isn't a Kubernetes Secret enough?

- **Base64 is not encryption**: anyone with `get secrets` in the namespace, or access to etcd/backups, has the value.
- Improvements:
  - **Encryption at rest** with KMS.
  - Restricted **RBAC**.
  - **Mount as files** instead of env vars (env vars leak into logs, crash dumps, `/proc`).
  - **External Secrets / Secrets Store CSI**: the source of truth is a secret manager with audit and rotation.
- To keep them in Git (GitOps), use **Sealed Secrets** or **SOPS**.

## 3. A secret was pushed to main: what now?

1. **Revoke and rotate immediately**: bots scan public GitHub within minutes.
2. Check **access logs** to see whether the key was used.
3. Remove it from history with `git filter-repo` or BFG, force-push, have everyone re-clone; forks, caches and old PRs may still hold copies, so **step 1 is what matters**.
4. Prevention: **secret scanning + push protection**, a `gitleaks` pre-commit hook.

## Summary

- No secrets in code/images; OIDC instead of long-lived keys.
- Pin actions by SHA, least privilege, no secrets for fork PRs.
- K8s Secrets are base64: encrypt etcd, RBAC, mount files, use a secret manager.
- Leaked secret: rotate first, clean history later.

## Follow-up questions

- **Rotating a DB password without downtime?** Two valid credentials at once, or Vault dynamic secrets.
- **Reading mounted secret files in Spring Boot?** `spring.config.import=configtree:/etc/secrets/`.
- **Trap:** "Deleting the commit with the secret is enough." A leaked secret must be treated as compromised and replaced.

::::deep[Moved action tags, and workload identity]
Action tags can be repointed to other commits: the `tj-actions/changed-files` incident in 2025 and `aquasecurity/trivy-action` in March 2026, when 76 of 77 tags were moved to code that stole secrets. Pinning by SHA (with Dependabot updating the SHAs) blocks this kind of attack. Better still is dropping static secrets altogether: **workload identity** (IRSA on EKS, Workload Identity on GKE) lets pods get short-lived cloud credentials through their service account.
::::
