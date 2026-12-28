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

A namespace splits the cluster into areas. A Role lists permissions, and a RoleBinding grants that Role to people or to a ServiceAccount, which is a pod's identity.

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

## 1. Granting access to logs but not to Secrets

Create a Role in namespace `shop` for `pods` and `pods/log` with `get` and `list`, then a RoleBinding that grants it to the dev group. You don't write a line forbidding Secrets, because RBAC only has allow rules: if `secrets` isn't listed, they can't read it.

| Object | Scope |
| --- | --- |
| Role | permissions in one namespace |
| ClusterRole | cluster-wide, or reused across namespaces |
| RoleBinding | grants within one namespace |
| ClusterRoleBinding | grants across the whole cluster (careful) |

When several namespaces need the same permissions, write one ClusterRole and a RoleBinding in each. The grant still applies only in the RoleBinding's namespace.

## 2. Disabling the ServiceAccount token when it isn't needed

Every pod runs under a ServiceAccount, and by default Kubernetes mounts its token into the container. Whoever takes over the pod can use that token on the Kubernetes API. Most Spring Boot apps never call that API, so turn it off:

```yaml
spec:
  serviceAccountName: order-service
  automountServiceAccountToken: false
```

On EKS a ServiceAccount can also carry an IAM role through Pod Identity, so the app reads S3 without access keys.

## 3. Namespaces don't block traffic between pods

A namespace separates names, quotas and RBAC scope, and leaves the network open. To stop pods calling across namespaces, add a NetworkPolicy.

## Follow-up questions

- **Check whether someone has access?** `kubectl auth can-i get secrets -n shop --as alice`.
- **Limit resources per team?** `ResourceQuota` and `LimitRange` per namespace.
- **Trap:** Granting `list` on `secrets` so devs can see the names already leaks the passwords, because `list` returns the Secret contents too.
