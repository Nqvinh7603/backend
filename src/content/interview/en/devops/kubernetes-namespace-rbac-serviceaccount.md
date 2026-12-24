---
status: hidden
title: "What are namespaces, RBAC and ServiceAccounts in Kubernetes? How do you grant access to pods and developers?"
level: mid
access: pro
order: 590
subtopic: kubernetes
tags: [kubernetes, rbac, namespace, security]
posts: [kubernetes-cho-backend-dev-phan-2, kubernetes-cho-backend-dev]
related: [kubernetes-configmap-vs-secret, secrets-management-ci-kubernetes, aws-iam-user-role-policy]
quiz:
  question: "Developers need pod logs in namespace `shop` but must not read Secrets. What's the right grant?"
  options:
    - "A Role in `shop` for `pods`, `pods/log` with get, list; a RoleBinding to the dev group"
    - "A ClusterRoleBinding to `cluster-admin`, and ask devs not to read Secrets"
    - "A separate namespace for devs, since namespaces block Secret reads"
    - "Let devs log in with the namespace's `default` ServiceAccount"
  answer: 0
  why: "RBAC only allows, there are no deny rules; leaving out `secrets` means they can't be read. A namespace only groups resources, it doesn't restrict access by itself."
  wrong:
    - "`cluster-admin` can read every Secret in the cluster; a request to behave is not access control."
    - "A namespace only groups resources and blocks nothing; the logs they need are in `shop`, not in a new namespace."
    - "A ServiceAccount is an identity for pods, not people; with a shared token you cannot tell who did what."
---

## Short answer

A **namespace** splits the cluster into areas. **RBAC**: a **Role** lists permissions, a **RoleBinding** grants the Role to people or to a **ServiceAccount** (a pod's identity).

```mermaid
flowchart TD
  U["Dev group"] --> RB["RoleBinding"]
  SA["Pod's ServiceAccount"] --> RB
  RB --> R["Role: get, list pods"]
  R --> NS["Only in namespace shop"]
```

**3 points to say:**

1. RBAC only allows; there are no deny rules.
2. Role per namespace, ClusterRole cluster-wide.
3. Pods that don't call the API get no token.

## 1. How do the four RBAC objects differ?

Like building access badges: the Role is the list of rooms, the Binding prints a person's name on the badge.

| Object | Scope |
| --- | --- |
| Role | permissions in one namespace |
| ClusterRole | cluster-wide, or reused across namespaces |
| RoleBinding | grants within one namespace |
| ClusterRoleBinding | grants across the whole cluster (careful) |

## 2. Does a Spring Boot pod need a ServiceAccount?

Most apps never call the Kubernetes API, so turn the token off: a compromised pod then has nothing to use. On EKS a ServiceAccount can also carry an **IAM role** (Pod Identity) to read S3 without access keys.

```yaml
spec:
  serviceAccountName: order-service
  automountServiceAccountToken: false
```

## 3. What does a namespace block?

A namespace only **groups**: names, quotas, RBAC per area. By default a pod in one namespace can still call pods in another; blocking traffic needs a **NetworkPolicy**.

## Follow-up questions

- **Check whether someone has access?** `kubectl auth can-i get secrets -n shop --as alice`.
- **Limit resources per team?** `ResourceQuota` and `LimitRange` per namespace.
- **Trap:** "Grant `list secrets` so devs only see names." `list` returns the Secret contents too.
