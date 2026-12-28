---
title: "Argo CD: how do you enable self-heal and prune safely, handle drift, and pick Sealed Secrets or External Secrets for GitOps secrets?"
level: senior
order: 1160
subtopic: gitops-helm
access: pro
tags: [argo-cd, gitops, kubernetes, secrets, sealed-secrets, external-secrets]
posts: [gitops-va-argo-cd]
related: [gitops-argocd-vs-push-deploy, argocd-app-of-apps-sync-waves, secrets-management-ci-kubernetes, kubernetes-hpa-autoscaling-spring-boot]
quiz:
  question: "An Argo CD app has self-heal on. HPA scales the Deployment to 8 pods at peak, but Argo CD keeps pulling it back to 3 (the value in Git). How do you fix it?"
  options:
    - "Turn off HPA and let Argo CD own the pod count"
    - "Turn off self-heal for every app"
    - "Let HPA commit the pod count to Git"
    - "Drop `replicas` from the manifest in Git, or `ignoreDifferences` on `/spec/replicas`"
  answer: 3
  why: "Two owners of one field keep overwriting each other. Let HPA own `replicas`: remove it from Git, or declare `ignoreDifferences` (with `RespectIgnoreDifferences=true`)."
  wrong:
    - "Turning off HPA throws away scaling at peak, the very thing you need."
    - "Only one field is contested; disabling self-heal everywhere gives up drift correction for everything else."
    - "HPA cannot write to Git, and a commit per scale event would turn Git into a pod-count log."
---

## Short answer

Self-heal pulls the cluster back to Git after hand edits (drift). Prune deletes what was removed from Git. Raw secrets never go into Git.

| | Sealed Secrets | External Secrets Operator |
|---|---|---|
| Value lives in | Git, encrypted with the cluster's key | Vault, AWS Secrets Manager |
| Rotation | re-encrypt, commit | change it in the store, it syncs |
| Lose the cluster key | can't decrypt | no impact |
| Fits | small teams without a secret store | a secret store already, many clusters |

**3 points to say:**

1. Each field has one owner: Git or a controller.
2. Block pruning for precious resources.
3. Git holds only encrypted secrets or references.

## 1. Self-heal overwrites changes made with `kubectl`

During an incident an engineer flips a feature variable from `true` to `false` directly on the cluster. Git still says `true`, so seconds later self-heal sets it back.

A hotfix has to be a commit too: small and merged fast. If it can't wait, pause auto-sync on that one app, then commit and turn it back on.

## 2. HPA and self-heal conflict over `replicas`

HPA scales to 8 and self-heal pulls it back to 3. Let HPA own `replicas`: remove the field from the manifest, or tell Argo CD to ignore it.

```yaml
syncPolicy:
  automated: { prune: true, selfHeal: true }
  syncOptions: [RespectIgnoreDifferences=true, PruneLast=true]
ignoreDifferences:
  - { group: apps, kind: Deployment, jsonPointers: [/spec/replicas] }
---
# on a PVC: never pruned
metadata:
  annotations: { argocd.argoproj.io/sync-options: Prune=false }
```

## 3. Protecting a PVC from pruning with `Prune=false`

To Argo CD, renaming a PVC in Git means deleting the old one and creating a new one. With prune on, the old PVC really is deleted and its data may go with it, which is why it carries `Prune=false`. Before you sync, run `argocd app diff` to see whether the drift comes from a person, another controller or default values.

## Follow-up questions

- **Sealed Secrets with many clusters?** One key per cluster, so you encrypt separately for each.
- **What about SOPS?** Files encrypted with KMS or age, decrypted by an Argo CD plugin.
- **Trap:** The parent app has prune on and someone deletes a child Application file from Git: the child app goes too, with its workloads if it has the finalizer. See [App of Apps and sync waves](https://steelreed.com/en/interview/devops/argocd-app-of-apps-sync-waves/).
