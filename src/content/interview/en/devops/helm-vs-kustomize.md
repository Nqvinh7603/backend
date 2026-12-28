---
title: "How do Helm and Kustomize differ? When do you pick which?"
level: mid
access: pro
order: 1120
subtopic: gitops-helm
tags: [helm, kustomize, kubernetes, gitops]
posts: [kubernetes-cho-backend-dev-phan-2, gitops-va-argo-cd]
related: [helm-charts-values-per-env, helm-upgrade-atomic-hooks, gitops-argocd-vs-push-deploy]
quiz:
  question: "A team has 2 internal services, wants plain YAML, and staging differs from prod only in replicas and image tag. Simplest choice?"
  options:
    - "Kustomize: one base, staging and prod overlays change only replicas and tag"
    - "A custom Helm chart with 40 values per service"
    - "Copy all YAML into 2 folders and edit by hand"
    - "Generate the YAML with Terraform"
  answer: 0
  why: "Kustomize patches plain YAML with overlays, no templates, built into `kubectl apply -k`. Helm fits when you package a chart for others to install, with versions and rollback."
  wrong:
    - "A 40-value template for a difference of replicas and tag is overkill, and a chart is no longer plain YAML."
    - "Two copies drift apart: every change must be made twice and one is easily missed."
    - "It adds a tool and a state file just to produce YAML, while `kubectl apply -k` is built in."
---

## Short answer

Helm fills templates from `values.yaml` and packages them as a versioned chart you can install and roll back. Kustomize has no templates: you keep one set of plain YAML (the base), and each environment has an overlay that patches it, applied with `kubectl apply -k`.

| | Helm | Kustomize |
|---|---|---|
| Approach | templates + values | base + patches |
| Packaging, versions | yes (chart, OCI registry) | no |
| Rollback | `helm rollback` | via Git, Argo CD |
| Third-party software | the norm (cert-manager, Prometheus) | rare |
| Readability | messy with many `if`s | real YAML |

**3 points to say:**

1. Helm packages, Kustomize patches.
2. Install third-party software with Helm.
3. You can combine both.

## 1. The production overlay lists only two differences

Run `kubectl apply -k k8s/overlays/prod` with the file below and Kustomize reads all the YAML in `base`, changes the tag of the `shop-api` image, sets replicas to 4 and sends the result to the cluster.

```yaml
# k8s/overlays/prod/kustomization.yaml
resources: [../../base]
images:
  - name: shop-api
    newTag: "3f9c2a1"
patches:
  - target: { kind: Deployment, name: shop-api }
    patch: |-
      - op: replace
        path: /spec/replicas
        value: 4
```

The `base` folder is still ordinary YAML that you can open and read. To do the same with Helm, you'd rewrite the Deployment as a template and put `{{ .Values... }}` wherever something may change.

## 2. Kustomize for your own apps, Helm for other people's

With two internal services where staging and production differ only in replicas and tag, pick Kustomize. There is nothing to package yet, and newcomers don't have to learn a template syntax.

Pick Helm when other people install the chart: they need clear versions, plenty of options and a rollback command. That is also why cert-manager and Prometheus are usually installed from charts. Argo CD reads both, so using them side by side in one cluster is fine.

If you must change something a third-party chart doesn't expose, you can render it with Helm and patch the result with Kustomize, through the `helmCharts` field and the `--enable-helm` flag.

## Follow-up questions

- **How does Helm split values per environment?** See [Helm charts and per-environment values](https://steelreed.com/en/interview/devops/helm-charts-values-per-env/).
- **How do you see the final YAML before applying?** `helm template` or `kubectl kustomize k8s/overlays/prod`.
- **Trap:** Building a chart for 2 services just because Helm has more features. A few months later the templates are full of `{{ if }}` and nobody dares to touch them.
