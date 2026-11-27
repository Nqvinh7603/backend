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

Secrets never live in code or images. In the pipeline: store them per environment (GitHub Environments with required reviewers), give each job least privilege, and use OIDC to get short-lived cloud credentials instead of long-lived keys. In Kubernetes: a Secret is just base64, so you need etcd encryption, tight RBAC and preferably sync from a secret manager (Vault, AWS Secrets Manager) via the External Secrets Operator. If a secret is pushed: treat it as leaked, revoke and rotate immediately, and only then clean history.

## Deep dive

### Pipeline and supply chain

- **OIDC:** the job requests a signed token from GitHub, the cloud exchanges it for credentials that live minutes, scoped to repo/branch/environment. No access key left to leak.
- **Third-party actions:** pin by commit SHA, not by tag (tags can be moved, as in the 2025 `tj-actions/changed-files` incident and the March 2026 `aquasecurity/trivy-action` incident, when 76 of 77 tags were moved to secret-stealing code), set minimal `permissions:` (`contents: read`), never expose secrets to jobs running fork PR code, and split build (no secrets) from deploy (secrets, approval required).
- Secrets are masked in logs, but masking does not stop malicious code from exfiltrating them.

### Why Kubernetes Secrets are not enough

Base64 is not encryption; anyone with `get secrets` in the namespace or access to etcd/backups has the values. Improve with encryption at rest via KMS, restricted RBAC, mounting as files rather than env vars (env vars leak into logs, crash dumps, `/proc`), and External Secrets/Secrets Store CSI so the source of truth is a secret manager with audit and rotation. To keep them in Git (GitOps), use Sealed Secrets or SOPS.

### A secret pushed to main

1. **Revoke and rotate now** — bots scan public GitHub within minutes.
2. Check access logs to see whether the key was used.
3. Purge it from history with `git filter-repo` or BFG, force push, and have everyone re-clone; forks, caches and old PRs may still hold copies, which is why step 1 is the one that matters.
4. Prevent: secret scanning with push protection, a `gitleaks` pre-commit hook.

## Tips & follow-ups

- Strong signal: prefer short-lived credentials and workload identity (IRSA, Workload Identity) over static secrets.
- Follow-up: "Rotating a DB password without downtime?" — support two valid credentials at once, or Vault dynamic secrets.
- Spring Boot reads file-mounted secrets via `spring.config.import=configtree:/etc/secrets/`.
- **Common misconception:** deleting the commit that contained the secret is enough; an exposed secret must be considered compromised and replaced.
