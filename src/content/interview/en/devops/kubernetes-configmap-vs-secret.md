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

A ConfigMap holds plain config. A Secret holds passwords and tokens, but only as base64, with no encryption. Values loaded as env need new pods to change; files from a volume update by themselves.

| Loaded as | On change | Good for |
| --- | --- | --- |
| `env` / `envFrom` | roll the pods | values that rarely change |
| volume (files) | file updates in ~1 min | certs, config files |
| volume with `subPath` | never updates | avoid |

**3 points to say:**

1. Secrets need RBAC and etcd encryption.
2. Env is read once at start.
3. Roll out deliberately after a change.

## 1. Why env variables don't pick up ConfigMap changes

`DB_POOL_SIZE` is 10 and lives in the `order-config` ConfigMap, and the container loads it as an environment variable:

```yaml
envFrom:
  - configMapRef: { name: order-config }   # SPRING_PROFILES_ACTIVE, ...
  - secretRef:    { name: order-db }       # DB_PASSWORD
```

You `kubectl apply` the value 20. Environment variables are read only when the container starts, so running pods keep 10, and Kubernetes won't restart them for you.

With a volume mount, the kubelet updates the file after about a minute. Whether the app reads that file again is up to the app.

## 2. Triggering a rollout when a ConfigMap changes

Running `kubectl rollout restart deployment/order` after the edit is enough, but easy to forget. Better to let the tooling do it: Helm charts put a hash of the config in a pod annotation, and Kustomize adds one to the ConfigMap name. When the hash changes, the pods are recreated.

For easy rollback, use versioned names such as `order-config-v7` with `immutable: true`, so nobody edits one by accident.

## 3. Protecting Secrets with RBAC and etcd encryption

Run `kubectl get secret order-db -o yaml`, decode the base64, and there is `DB_PASSWORD`. So keep RBAC tight, and encrypt etcd so a stolen backup is unreadable. Better still, keep passwords in Vault or AWS Secrets Manager and sync them in with External Secrets.

## Follow-up questions

- **Size limit?** 1 MiB per ConfigMap or Secret.
- **Spring Boot reading Secrets as files?** `spring.config.import=configtree:/etc/secrets/`.
- **Trap:** Committing Secret YAML to Git leaks the password. Base64 decodes in a second, and deleting the file leaves it in the Git history.
