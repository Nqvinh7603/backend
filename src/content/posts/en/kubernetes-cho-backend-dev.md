---
title: "Kubernetes for backend developers: architecture, Pods, Services, ConfigMaps, autoscaling and debugging failing pods"
description: "How Kubernetes runs on desired state and reconcile loops, what the control plane and nodes contain, how Pods, Deployments, StatefulSets and Jobs differ, ClusterIP/NodePort/LoadBalancer Services, Ingress and the Gateway API, ConfigMaps and Secrets, requests/limits and QoS, how the HPA computes replica counts, and a checklist for Pending, ImagePullBackOff, CrashLoopBackOff and OOMKilled."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, pod, service, hpa, configmap, debugging]
---

:::summary
```mermaid
flowchart LR
  U["kubectl apply"] --> API["API server + etcd"]
  API --> CM["Controller: keep N pods"]
  API --> S["Scheduler: pick a node"]
  S --> K["kubelet runs containers"]
  C["Client"] --> I["Ingress / Gateway"] --> SV["Service"] --> P["Ready pod"]
```

- Kubernetes runs on **desired state**: declare YAML, controllers keep pulling reality back to match.
- Pod IPs are **temporary**; a Deployment keeps the pod count, a Service gives a stable address to **ready** pods.
- `requests` drive scheduling and the HPA; exceeding the memory `limit` means OOMKilled (exit 137), CPU means throttling.
- A Secret is just base64; a ConfigMap injected as env vars doesn't update itself.
- Debugging: `describe` (read Events) and `logs --previous`, not just `get pods`.

**Read on if:** your pod is stuck in `CrashLoopBackOff` and the logs are empty.
:::

::::sheet
### Desired state
You **declare** the state you want in YAML; controllers keep comparing it with reality and take steps to match. A node dies at midnight and the controller recreates the pods.

```mermaid
flowchart TD
  Y["YAML in Git"] -->|"kubectl apply"| A["API server stores in etcd"]
  A --> C["Controller compares desired vs actual"]
  C -->|"pod missing"| P["Create a new pod"]
  P --> C
```

### Who does what in the cluster
Everything goes through the **API server** and is stored in etcd; the other components just watch the API server and react.

| Component | Job |
| --- | --- |
| API server | The only read/write door, RBAC |
| etcd | Stores all cluster state, Raft |
| Scheduler | Picks a node by requests, taints |
| kubelet (every node) | Runs containers, probes, reports status |

### Pods and workloads
A **pod** has its own IP but is **ephemeral**: when it dies you get a new pod and a new IP. You almost never create pods directly; you use a workload.

- **Deployment**: stateless APIs, rolling updates
- **StatefulSet**: `kafka-0`, `kafka-1`, one volume per pod
- **DaemonSet**: exactly one pod per node, log agents
- **Job, CronJob**: migrations, batches that finish

### Services and the way in
A **Service** gives a stable name and IP and balances only across **ready** pods. One Ingress or Gateway API is the shared front door, routing by host and path.

```mermaid
flowchart TD
  I["Internet"] --> G["Ingress or Gateway API"]
  G -->|"host, path"| S["ClusterIP Service"]
  S --> P1["Ready pod"]
  S --> P2["Ready pod"]
```

### requests, limits and HPA
**requests** drive scheduling and are the HPA's denominator; **limits** are a hard ceiling. HPA: `desired = ceil(current × metric / target)`.

| | Used for | When exceeded |
| --- | --- | --- |
| `requests` | Scheduling, HPA CPU % | No penalty |
| Memory `limits` | RAM ceiling | `OOMKilled`, exit 137 |
| CPU `limits` | CPU ceiling | Throttled, p99 jumps |

### Debugging a broken pod
Go in order: `get` → `describe` (read the **Events**) → `logs --previous` → `exec`. Each status has a familiar set of causes.

- `Pending`: no node has enough requests
- `ImagePullBackOff`: wrong tag, missing `imagePullSecrets`
- `CrashLoopBackOff`: bad config, liveness killing it
- `0/1 READY`: readiness on the wrong path or port

### Remember
- Never store a pod's IP; call through a Service.
- Secrets are just base64, not encryption.
- Env vars from a ConfigMap don't update on their own.
- Slow Spring Boot startup: use a `startupProbe`.
### Interview points
- Deployment vs Service? → Deployment keeps pod count; Service gives a stable address.
- requests vs limits? → requests for scheduling, limits are the hard ceiling.
- Pod in CrashLoopBackOff? → `describe` for Events, `logs --previous`, exit code.
### Common mistakes
- Checking only `kubectl get pods`; the real cause sits in Events and old logs.
- No `requests`: blind scheduling, CPU-based HPA can't work.
- A Service with no endpoints because its `selector` misses the pod `labels`.
::::

## 1. The problem

Spring Boot takes 40 seconds to start. The liveness probe starts checking at second 10 and restarts after 3 failures. The pod sits in `CrashLoopBackOff` forever, and `kubectl get pods` only says "restarting".

## 2. Key idea

Docker runs containers on one machine. **Kubernetes** runs them across many machines like a thermostat: you set "3 pods" and **controllers** measure and correct until there are 3. If a node dies at midnight, its pods are recreated elsewhere. Everything goes through the **API server** and is stored in **etcd**; the **scheduler** picks a node, the **kubelet** on that node runs the containers.

### 2.1 Which workload?

A **Pod** is one or a few containers sharing an IP. A dead pod is replaced by a **new** pod with a new IP, so never store pod IPs.

| Kind | Use when | Don't use when |
| --- | --- | --- |
| **Deployment** | APIs, stateless workers | you need fixed names and disks |
| **StatefulSet** | Kafka, databases: `kafka-0`, one disk per pod | stateless services |
| **DaemonSet** | log and monitoring agents: one pod per node | business apps |
| **Job / CronJob** | migrations, batches that finish | long-running services |

### 2.2 How does a request reach a pod?

A **Service** gives a stable DNS name and virtual IP to pods matching its `selector` **and ready**. `ClusterIP` (the default) is reachable only inside the cluster; `LoadBalancer` asks the cloud for a load balancer. **Ingress** or the **Gateway API** routes HTTP by host and path to many services through one entry point. "Service has no endpoints" almost always means the `selector` doesn't match the pod `labels`, or every pod fails readiness.

### 2.3 requests, limits and autoscaling

- **requests**: what the node reserves; the scheduler uses it, the HPA uses it as the denominator.
- **limits**: hard caps. Exceed memory and you're killed (`OOMKilled`, exit 137); exceed CPU and you're **throttled**, p99 climbs.
- **HPA**: `desired = ceil(current × metric / target)`. CPU is measured as % of **requests**; no requests means CPU-based HPA doesn't work.
- A **Secret** is just base64. Real protection is RBAC, etcd encryption, an external secret store.

## 3. A sample manifest

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: order-service }
spec:
  replicas: 3
  selector: { matchLabels: { app: order-service } }   # must match the labels below
  template:
    metadata: { labels: { app: order-service } }
    spec:
      containers:
        - name: app
          image: registry.local/order-service:1.4.2     # pinned tag, not :latest
          ports: [{ containerPort: 8080 }]
          env: [{ name: JAVA_TOOL_OPTIONS, value: "-XX:MaxRAMPercentage=75" }]
          resources:
            requests: { cpu: 500m, memory: 768Mi }
            limits: { memory: 768Mi }                   # exceed it and you're OOMKilled
          startupProbe:   { httpGet: { path: /actuator/health/liveness, port: 8080 }, failureThreshold: 30, periodSeconds: 2 }
          livenessProbe:  { httpGet: { path: /actuator/health/liveness, port: 8080 } }
          readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }
```

`startupProbe` allows 60 seconds to start; liveness only runs after startup succeeds. Changing a ConfigMap doesn't restart pods; Helm and Kustomize put its hash in an annotation so each change becomes a rollout.

::::deep[Debugging failing pods: symptoms and commands]
| Symptom | Common cause | Where to look |
| --- | --- | --- |
| `Pending` | no node has enough requests left | Events `FailedScheduling` |
| `ImagePullBackOff` | wrong tag, missing `imagePullSecrets` | Events |
| `CrashLoopBackOff` | config error, liveness killing it | `logs --previous`, exit code |
| `OOMKilled` (137) | heap + off-heap > limit | `describe` → Last State |
| `0/1 READY` | readiness wrong path/port | Events |

```bash
kubectl describe pod <pod> -n shop        # Events at the bottom: the real reason
kubectl logs <pod> -n shop --previous     # logs from the run that just died
kubectl get endpointslices -l kubernetes.io/service-name=order-service -n shop
kubectl port-forward svc/order-service 8080:80 -n shop
kubectl rollout undo deploy/order-service -n shop
```

Exit codes: `1` app error, `137` = SIGKILL (OOM, or not stopped within the grace period), `143` = SIGTERM (normal stop).
::::

## 4. Working with AI

**Delegate to AI:** writing manifests and Helm charts, reading long `describe` output.

**Check yourself:**

- [ ] The Service `selector` matches the pod template `labels`.
- [ ] CPU and memory `requests` are set; the memory limit covers heap + off-heap.
- [ ] Slow-starting apps have a `startupProbe`; liveness doesn't check the DB.
- [ ] Images use pinned tags; Secrets aren't committed to Git.

## 5. Exercises

### Exercise 1: How many pods will the HPA run?

AI configured: 4 pods, CPU request 500m, HPA target 70%, `minReplicas: 2`, `maxReplicas: 20`, noting "enough for any traffic spike". Compute the pod count when average CPU per pod is 450m, 370m, 2000m. Is "enough for any spike" true?

::::deep[Solution to Exercise 1]
- **450m** = 90% → `ceil(4 × 90/70)` = **6**.
- **370m** = 74% → within the default 10% tolerance, stays at **4**.
- **2000m** = 400% → 23, capped at **20**. 400% shows requests are set far below real load.
- Not true: the HPA reacts tens of seconds after metrics, and a JVM pod needs tens more seconds to be ready. Keep `minReplicas` enough for base load and scale ahead of peaks. Queue workers scale better on lag (KEDA) than on CPU.
::::

### Exercise 2: The Service doesn't answer

The `payment-service` pod is `Running 1/1`, but calling `http://payment-service/actuator/health` from another pod gives `Connection refused`. What do you check, in order?

::::deep[Solution to Exercise 2]
1. `kubectl get endpointslices -l kubernetes.io/service-name=payment-service`: empty → `selector` doesn't match `labels`, or the pod isn't ready.
2. Endpoints exist but still refused → `targetPort` differs from the app's port, or the app listens only on `127.0.0.1`.
3. `kubectl port-forward pod/<pod> 8080:8080`: works means the Service is wrong, fails means the app is.
4. Another namespace needs `payment-service.<namespace>`. A blocking NetworkPolicy usually gives a timeout, not refused.
::::

## Summary

- Declare desired state; controllers fix reality to match.
- Pods are temporary; a Service points at ready pods through its `selector`.
- `requests` feed the scheduler and HPA; exceeding the memory limit is OOMKilled 137.
- Slow-starting apps need a `startupProbe`.
- Debug with Events and `logs --previous`.

Further reading: [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

## Useful phrases for interviews

- "Kubernetes is declarative: controllers keep reconciling the actual state towards what we declared."
- "Pods are cattle, not pets; we never rely on a pod's IP."
- "A Service only routes to ready pods, so readiness decides who gets traffic."
- "We expose public HTTP APIs through a Gateway, not one load balancer per service."
- "CPU utilization in the HPA is relative to requests, so wrong requests mean wrong scaling."
- "Exit code 137 means SIGKILL, usually the OOM killer or a failing liveness probe."
- "A Secret is base64, not encryption; we keep the real secrets in Vault."
- "First thing I run on a broken pod is describe, then logs with --previous."

---

Self-compiled notes from official documentation and hands-on practice.
