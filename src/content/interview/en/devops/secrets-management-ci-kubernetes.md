---
title: "How do you manage secrets in CI/CD and Kubernetes? What do you do if a secret was pushed to Git?"
level: senior
access: pro
order: 660
subtopic: delivery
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
---

## Short answer

Secrets **never live in code or images**. Pipelines use **OIDC** to get cloud credentials that **live a few minutes** instead of long-lived keys; a Kubernetes Secret is **just base64**, so the source of truth should be a **secret manager** synced into the cluster.

```mermaid
flowchart TD
  CI["CI job"] -->|"OIDC token"| CL["Cloud: minutes-long credential"]
  SM["Vault / Secrets Manager"] -->|"External Secrets"| KS["K8s Secret<br/>enable etcd encryption, RBAC"]
  KS -->|"mounted as file"| P["Pod"]
```

**3 points to say:**

1. CI: **OIDC** instead of long-lived keys, **pin actions by SHA**, minimal `permissions`, **no secrets for fork PRs**.
2. A K8s Secret is **base64, not encryption**: enable encryption at rest, tight RBAC, **mount as files**, source from a **secret manager**.
3. Leaked a secret: **revoke and rotate immediately**, check access logs, and only then clean Git history.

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

## Follow-up questions

- **Rotating a DB password without downtime?** Two valid credentials at once, or Vault dynamic secrets.
- **Reading mounted secret files in Spring Boot?** `spring.config.import=configtree:/etc/secrets/`.
- **Trap:** "Deleting the commit with the secret is enough." A leaked secret must be treated as compromised and replaced.

::::deep[Moved action tags, and workload identity]
Action tags can be repointed to other commits: the `tj-actions/changed-files` incident in 2025 and `aquasecurity/trivy-action` in March 2026, when 76 of 77 tags were moved to code that stole secrets. Pinning by SHA (with Dependabot updating the SHAs) blocks this kind of attack. Better still is dropping static secrets altogether: **workload identity** (IRSA on EKS, Workload Identity on GKE) lets pods get short-lived cloud credentials through their service account.
::::

::::deep[Choosing a secret store: Vault, a cloud secret manager, Kubernetes Secrets or environment variables]
| | Vault / OpenBao | AWS Secrets Manager, GCP Secret Manager, Azure Key Vault | Kubernetes Secret | Env vars, `.env` |
|---|---|---|---|---|
| Automatic rotation | Strong, with **dynamic secrets** | Yes (AWS via Lambda) | No | No |
| Audit | Yes | Yes (CloudTrail…) | Limited | No |
| Operations | Heavy: HA, unsealing | Managed | Built in | None |
| Fits | Many environments, on-prem | Already on one cloud | An intermediate layer to pods | Local dev |

**Dynamic secrets**: Vault creates a separate DB account per request with a TTL of tens of minutes and revokes it on expiry, so a leak does short-lived damage. Applications authenticate to the store with an **identity** (a Kubernetes service account, an IAM role), not with yet another API key. Mind the licence: HashiCorp moved Vault to the BSL in 2023; if you need open source, there's **OpenBao** (Linux Foundation).
::::
