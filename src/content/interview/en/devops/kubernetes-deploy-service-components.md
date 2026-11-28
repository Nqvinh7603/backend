---
title: "Which components do you need to deploy a service to Kubernetes, and what is each one for?"
level: mid
access: pro
order: 75
tags: [kubernetes, deployment, manifest]
posts: [kubernetes-cho-backend-dev]
related: [kubernetes-pod-deployment-service, kubernetes-readiness-liveness-probes, kubernetes-requests-limits-jvm-hpa, secrets-management-ci-kubernetes]
---

## Short answer

At minimum a **Deployment** (runs N pods from an image, rolling updates) and a **Service** (a stable DNS name in front of the pods). To expose it outside, add an **Ingress** or the **Gateway API** (`HTTPRoute`). Configuration stays out of the image in a **ConfigMap** and a **Secret**. Running reliably in production also needs **probes**, **requests/limits**, an **HPA** (autoscaling), a **PodDisruptionBudget** (don't lose every pod during node maintenance), a least-privilege **ServiceAccount** and a **NetworkPolicy**.

## 1. Which question does each component answer?

| Component | Answers |
|---|---|
| Namespace | Which team/environment owns it, what quota |
| Deployment | Which image, how many copies, how to update |
| Service | Which name to call it by |
| Ingress / HTTPRoute | Which host/path from outside routes here, where TLS ends |
| ConfigMap / Secret | Where config and passwords come from |
| HPA | When to add or remove pods |
| PodDisruptionBudget | How many pods may go down during a node drain |
| ServiceAccount, NetworkPolicy | Which APIs the pod may call, who may call the pod |

## 2. What does the essential Deployment look like?

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: order, namespace: shop }
spec:
  replicas: 3
  selector: { matchLabels: { app: order } }
  template:
    metadata: { labels: { app: order } }
    spec:
      containers:
        - name: app
          image: ghcr.io/acme/order:1.4.0          # immutable tag, never latest
          ports: [{ containerPort: 8080 }]
          envFrom: [{ configMapRef: { name: order-config } }, { secretRef: { name: order-db } }]
          resources:
            requests: { cpu: 500m, memory: 768Mi }
            limits: { memory: 768Mi }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }
          livenessProbe:  { httpGet: { path: /actuator/health/liveness, port: 8080 } }
```

## 3. What breaks when a component is missing?

- **No readiness probe**: pods get traffic before the app has started, and every deploy throws 502s.
- **No requests**: the scheduler places pods badly, and a CPU-based HPA can't compute anything.
- **No PDB**: a node drain can take down every pod of the service at once.
- **Secrets written straight into YAML in Git**: base64 is not encryption; use External Secrets, Sealed Secrets or the cloud's secret manager.

## Summary

- Minimum: Deployment + Service; add Ingress/Gateway to expose it.
- Config and secrets live outside the image.
- Production: probes, requests/limits, HPA, PDB.
- Security: least-privilege ServiceAccount, NetworkPolicy.

## Follow-up questions

- **How do you manage several environments?** A Helm chart or Kustomize overlays; deploy with GitOps (Argo CD, Flux) so the cluster always matches Git.
- **Do pods pick up a changed ConfigMap?** Not as environment variables; you must roll out again. Mounted as files they update after a while, but the app must re-read them.
- **Trap:** "`kubectl apply` succeeded, so the deploy is done." Wait for `kubectl rollout status` and check readiness; apply only writes the desired spec.

::::deep[The remaining pieces: Service, HTTPRoute, PDB and HPA]
```yaml
apiVersion: v1
kind: Service
metadata: { name: order, namespace: shop }
spec: { selector: { app: order }, ports: [{ port: 80, targetPort: 8080 }] }
---
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: order, namespace: shop }
spec:
  parentRefs: [{ name: public-gw, namespace: infra }]
  hostnames: ["api.shop.vn"]
  rules: [{ matches: [{ path: { type: PathPrefix, value: /orders } }],
            backendRefs: [{ name: order, port: 80 }] }]
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: order, namespace: shop }
spec: { minAvailable: 2, selector: { matchLabels: { app: order } } }
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata: { name: order, namespace: shop }
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: order }
  minReplicas: 3
  maxReplicas: 10
  metrics: [{ type: Resource, resource: { name: cpu, target: { type: Utilization, averageUtilization: 70 } } }]
```

Spring Boot enables the `/actuator/health/liveness` and `/readiness` endpoints automatically when it detects it is running on Kubernetes. With an HPA, drop `replicas` from the Deployment in Git, otherwise every apply resets the pod count the HPA chose.
::::
