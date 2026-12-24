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
  why: "Two owners for one field fight. Let HPA own `replicas`: remove it from Git, or declare `ignoreDifferences` (with `RespectIgnoreDifferences=true`)."
  wrong:
    - "Turning off HPA throws away scaling at peak, the very thing you need."
    - "Only one field is contested; disabling self-heal everywhere gives up drift correction for everything else."
    - "HPA cannot write to Git, and a commit per scale event would turn Git into a pod-count log."
---

## Short answer

**Self-heal** pulls the cluster back to Git after hand edits (**drift**). **Prune** deletes what was removed from Git. Raw secrets never go into Git.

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

## 1. Scenario: a kubectl hotfix quietly disappears

- **Symptom:** during an incident an engineer runs `kubectl set env` to switch a feature off. Seconds later the errors are back.
- **Cause:** self-heal saw the cluster drift from Git and put it back.
- **Fix:** change it through Git (a small commit, merged fast). If it's truly urgent, pause auto-sync on that one app, then commit and re-enable.
- **What to say:** "With GitOps, hotfixes go through Git too."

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

## 2. Read the drift before fixing it

- `argocd app diff` shows where it drifts: a human edit, another controller, or default values.
- Renaming a resource in Git means delete old, create new. With prune on, the old one really goes.

## Follow-up questions

- **Sealed Secrets with many clusters?** One key per cluster, so you encrypt per cluster; that's why larger teams move to External Secrets.
- **What about SOPS?** Files encrypted with KMS or age, decrypted by an Argo CD plugin.
- **Trap:** the App of Apps parent has prune on and someone deletes a child Application file from Git: the child app is deleted with it (and its workloads, if it has the resources finalizer). See [App of Apps and sync waves](https://steelreed.com/en/interview/devops/argocd-app-of-apps-sync-waves/).
