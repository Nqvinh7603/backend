---
title: "Kubernetes for backend developers part 2: ConfigMaps, Secrets, Ingress, HPA"
description: "The follow-up to Kubernetes for backend developers: loading config with ConfigMaps and Secrets (env or files, and whether a change restarts pods), exposing many APIs through Ingress or the Gateway API, and letting the HPA add and remove Spring Boot pods on the right metric."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, configmap, secret, ingress, hpa]
---

:::summary
```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Spring Boot pod"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"adds, removes pods"| P
```

- A **ConfigMap** holds config, a **Secret** holds passwords; a Secret is only base64, not encryption.
- Loaded as **env**, a config change needs a rollout; loaded as **files**, it updates in about a minute.
- An **Ingress** is one shared HTTP entry for many Services, routing by host and path; it needs a controller.
- The **HPA** computes `ceil(pods × current / target)`; CPU is a % of requests.
- Scale-down waits 5 minutes; sudden spikes still need a high enough `minReplicas`.

**Read on if:** your pods already run (see [part 1](/en/posts/kubernetes-cho-backend-dev)) and you now need config, Internet access and autoscaling.
:::

## 1. The problem

You change `DB_POOL_SIZE` in a ConfigMap from 10 to 20 and `kubectl apply` succeeds. An hour later the pool is still 10. The same week the cloud bill shows 10 load balancers for 10 APIs, and the HPA adds 8 pods on every deploy.

## 2. Key idea

Part 1 got pods and Services running. This part answers three questions: **how config reaches the pod**, **how Internet traffic gets in**, **when to add pods**. Think of a shop: the price board on the wall (ConfigMap), the cash safe (Secret), one front door with a receptionist (Ingress), and a manager who calls in more staff when the queue grows (HPA).

### 2.1 Which way does config reach the pod?

| Loaded as | On change | Good for |
| --- | --- | --- |
| `env` / `envFrom` | roll the pods | values that rarely change |
| volume (files) | file updates in ~1 min | certs, config files, Secrets |
| volume with `subPath` | never updates | avoid |

A mounted file updates, but the app must re-read it: Spring loads `configtree` once at startup, so without a reload mechanism you still roll the pods. Kubernetes **doesn't restart pods** when a ConfigMap changes. Helm and Kustomize put a config hash in a pod annotation so every change becomes a rollout. Secrets need tight **RBAC** and **etcd encryption**; better still, sync them from Vault or AWS Secrets Manager.

### 2.2 How do you expose many APIs?

A `LoadBalancer` per Service means one billed load balancer each. For HTTP APIs, use **one Ingress** (or the **Gateway API**, its GA successor) routing by `host` and `path`, with TLS in one place and Services as `ClusterIP`. An Ingress object is just rules; a **controller** must read it. The community ingress-nginx stopped maintenance in March 2026.

### 2.3 What does the HPA scale on?

| Use when | Don't use when |
| --- | --- |
| API load rises and falls by the hour, CPU `requests` set | the database is the bottleneck |
| queue workers (scale on lag with KEDA) | scaling on JVM memory |
| load grows over several minutes | 10-second spikes (flash sales) |

## 3. In Java

Spring Boot reads a Secret mounted as files with `configtree`: each file is a property, the file name is the key.

```yaml
# Deployment: mount the Secret as files
volumes:
  - name: db
    secret: { secretName: order-db }      # key: spring.datasource.password
containers:
  - name: app
    volumeMounts: [{ name: db, mountPath: /etc/secrets, readOnly: true }]
    env:
      - name: SPRING_CONFIG_IMPORT
        value: "optional:configtree:/etc/secrets/"
      - name: DB_POOL_SIZE                 # env: a change needs a rollout
        valueFrom: { configMapKeyRef: { name: order-config, key: pool-size } }
# in the app: @Value("${spring.datasource.password}") reads the file
```

Other languages: Go and Node.js read env vars or files the same way; the reload problem is identical.

## 4. Working with AI

**Give the AI:** writing Ingress/HTTPRoute and HPA manifests and the ConfigMap and Secret mounts.

**Check yourself:**

- [ ] No Secret YAML is committed to Git.
- [ ] No `subPath` on files that must update.
- [ ] Containers have CPU `requests`; the HPA has a `minReplicas` covering base load.
- [ ] Services behind the Ingress are `ClusterIP`, not `LoadBalancer`.
- [ ] There is a maintained controller for the Ingress (or Gateway).

## 5. Exercises

### Exercise 1: a flapping HPA

The AI set an HPA with a 50% CPU target and a 200m CPU request, noting "sensitive so it handles load". Every deploy the pod count jumps from 3 to 10 and back to 3. Cause and fix?

::::deep[Solution to Exercise 1]
- JVM startup burns CPU and the 200m request is too low, so CPU % shoots to several hundred percent and the HPA asks for many pods.
- Fix: set requests to real steady-state CPU with a 60–70% target; keep the 300-second `scaleDown` stabilization; add a `startupProbe` so unready pods take no load.
- For I/O-heavy APIs, scale on requests/second per pod instead of CPU.
::::

## Summary

- ConfigMaps for config, Secrets for passwords; a Secret is only base64.
- Env is read once at start; roll out deliberately after a config change.
- Many HTTP APIs: one Ingress or Gateway, Services as ClusterIP.
- The HPA works on % of requests; no requests, no CPU scaling.
- The HPA can't save a sudden spike: keep `minReplicas`, scale on a schedule.

Further reading: [Kubernetes for backend developers (part 1)](/en/posts/kubernetes-cho-backend-dev).

## Useful phrases for interviews

- "Changing a ConfigMap doesn't trigger a rollout by itself; we hash the config into an annotation."
- "Env vars are read once at startup, mounted files update in about a minute."
- "A Secret is base64, not encryption; the protection is RBAC and etcd encryption."
- "We expose all HTTP APIs through one Gateway instead of a load balancer per service."
- "HPA CPU utilization is relative to requests, so wrong requests mean wrong scaling."
- "The HPA is too slow for a ten-second burst, so we keep a higher minReplicas before peaks."

---

Self-compiled notes from official documentation and hands-on practice.
