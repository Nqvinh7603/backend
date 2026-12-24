---
status: hidden
title: "What is Helm? How do charts and per-environment values work, and when isn't Helm worth it?"
level: mid
access: pro
order: 1110
subtopic: gitops-helm
tags: [kubernetes, helm, kustomize, deployment]
posts: [kubernetes-cho-backend-dev-phan-2, gitops-va-argo-cd]
related: [kubernetes-configmap-vs-secret, kubernetes-rolling-update-rollback, gitops-argocd-vs-push-deploy]
quiz:
  question: "Staging and production differ only in replicas, domain and CPU requests. What's the cleanest Helm setup?"
  options:
    - "Copy the chart into two folders and edit each per environment"
    - "Sprinkle `if env == prod` throughout the templates"
    - "One chart; `values-staging.yaml`, `values-prod.yaml` hold only the differences"
    - "Skip values and fix YAML on the cluster with `kubectl edit` after install"
  answer: 2
  why: "The chart holds what's shared, per-environment values files hold only the differences. Two copied charts drift apart; `kubectl edit` gets overwritten by the next deploy."
  wrong:
    - "Two copies drift apart: every fix has to be remembered in the other one too."
    - "Templates full of `if` are hard to read, and a new environment means editing templates again. Differences belong in values."
    - "Manual edits on the cluster are not in Git and get overwritten by the next `helm upgrade`."
---

## Short answer

**Helm** is a package manager for Kubernetes: a **chart** is YAML templates, **values** fill the blanks, and each install is a **release** you can roll back. For a few simple services, **Kustomize** is enough.

```mermaid
flowchart TD
  C["Chart: templates/"] --> R["helm upgrade --install"]
  V["values.yaml<br/>+ values-prod.yaml"] --> R
  R --> K["YAML sent to cluster"]
  K --> H["Release revision 7<br/>can helm rollback"]
```

**3 points to say:**

1. One chart, one values file per environment.
2. Releases have history and roll back.
3. Complex templates get hard to read.

## 1. How do you use it across environments?

Like a contract template with blanks: one shared form, each client fills in their own name and amount.

```bash
helm upgrade --install order ./chart \
  -f values.yaml -f values-prod.yaml \
  --set image.tag=3f9c2ab                 # tag = git SHA
helm rollback order 6                     # back to revision 6
```

Later files override earlier ones, so `values-prod.yaml` only lists the differences.

## 2. Helm or Kustomize?

| | Helm | Kustomize |
| --- | --- | --- |
| Approach | templates + values | plain YAML + patch overlays |
| Strong when | publishing charts, installing third-party software | a few internal services |
| Weak when | templates full of `if`, hard to read | complex logic |

Kustomize ships in `kubectl apply -k`, nothing extra to install.

## 3. When isn't it worth it?

Two or three manifests in one environment: Helm adds one more layer to learn and debug. Still use Helm to **install other people's software** (cert-manager, Prometheus), since official charts already exist.

## Follow-up questions

- **See the YAML Helm will send?** `helm template`, or the `helm diff` plugin to compare with what is running.
- **Secrets in values?** Don't commit them; use External Secrets or SOPS.
- **Trap:** "`helm rollback` also rolls back the database." It only reverts Kubernetes objects.
