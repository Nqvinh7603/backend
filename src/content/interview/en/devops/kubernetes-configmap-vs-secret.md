---
status: hidden
title: "How do ConfigMaps and Secrets differ? Env or volume, and do pods pick up config changes on their own?"
level: mid
access: pro
order: 520
subtopic: kubernetes
tags: [kubernetes, configmap, secret, configuration]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, secrets-management-ci-kubernetes, twelve-factor-app-spring-boot]
quiz:
  question: "The app reads `DB_POOL_SIZE` from a ConfigMap via `env`. You change it from 10 to 20 with `kubectl apply`. What do running pods see?"
  options:
    - "20 after about a minute, the kubelet syncs it"
    - "Still 10 until the pod is recreated"
    - "The pod restarts right away because the ConfigMap changed"
    - "20 immediately, but only in pods started afterwards"
  answer: 1
  why: "Environment variables are read only when the container starts. Volumes update on their own (about a minute late); for new env values you must roll the pods."
  wrong:
    - "The kubelet only syncs ConfigMaps mounted as volumes; env values are loaded once when the container starts."
    - "Kubernetes does not restart pods when a ConfigMap changes; you run `kubectl rollout restart` yourself."
    - "True for pods created later, but the question is about running pods, and those keep 10."
---

## Short answer

A **ConfigMap** holds plain config; a **Secret** holds passwords and tokens, and is only **base64**, not encrypted. Loaded as **env**, a change needs **new pods**; loaded as a **volume**, the file updates in about a minute.

| Loaded as | On change | Good for |
| --- | --- | --- |
| `env` / `envFrom` | roll the pods | values that rarely change |
| volume (files) | file updates in ~1 min | certs, config files |
| volume with `subPath` | never updates | avoid |

**3 points to say:**

1. Secrets need RBAC and etcd encryption.
2. Env is read once at start.
3. Roll out deliberately after a change.

## 1. How do you create and use them?

Like an office notice board (ConfigMap) and a small safe (Secret): anyone reads the board, only authorised people open the safe.

```yaml
envFrom:
  - configMapRef: { name: order-config }   # SPRING_PROFILES_ACTIVE, ...
  - secretRef:    { name: order-db }       # DB_PASSWORD
```

## 2. Does changing config restart the pod?

No. Kubernetes doesn't restart pods when a ConfigMap changes. Common fixes:

- `kubectl rollout restart deployment/order` after editing.
- Helm charts put a **hash of the config** in a pod annotation, Kustomize adds it to the ConfigMap name: a config change means a rollout.
- `immutable: true` ConfigMaps with versioned names (`order-config-v7`): easy rollback, no accidental edits.

## 3. How safe is a Secret?

Anyone who can read the Secret through the API has the password. You need tight **RBAC**, **etcd encryption**, and ideally sync from an external store (Vault, AWS Secrets Manager) with External Secrets.

## Follow-up questions

- **Size limit?** 1 MiB per ConfigMap or Secret.
- **Spring Boot reading Secrets as files?** `spring.config.import=configtree:/etc/secrets/`.
- **Trap:** "Committing Secret YAML to Git is fine, it's base64." Anyone decodes base64 in a second.
