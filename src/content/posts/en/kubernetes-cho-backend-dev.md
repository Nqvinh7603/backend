---
title: "Kubernetes for backend developers: architecture, Pods, Services, ConfigMaps, autoscaling and debugging failing pods"
description: "How Kubernetes runs on desired state and reconcile loops, what the control plane and nodes contain, how Pods, Deployments, StatefulSets and Jobs differ, ClusterIP/NodePort/LoadBalancer Services, Ingress and the Gateway API, ConfigMaps and Secrets, requests/limits and QoS, how the HPA computes replica counts, and a checklist for Pending, ImagePullBackOff, CrashLoopBackOff and OOMKilled."
date: 2026-11-19
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [kubernetes, pod, service, hpa, configmap, debugging]
---

Backend developers don't need to run the cluster, but they do need to read manifests, know how a request gets from the Internet to a pod, and debug their own pod when it won't run. Deploying without dropping requests is in the post on [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

:::summary
- Kubernetes runs on **desired state**: you declare YAML, controllers keep fixing reality to match.
- The control plane (API server, etcd, scheduler, controller manager) decides; nodes run kubelet and kube-proxy.
- A Pod's IP is **temporary**; a Deployment keeps the pod count, a Service gives a stable address to **ready** pods.
- Getting out: a `LoadBalancer` per service, or Ingress/Gateway API routing by host and path.
- `requests` drive scheduling and the HPA; exceed memory `limits` and you're OOMKilled (exit 137), exceed CPU and you're throttled.
- A Secret is only base64; env vars from a ConfigMap don't update on change.
- #1 debugging trap: only looking at `kubectl get pods`; the answer is in `kubectl describe` (Events) and `kubectl logs --previous`.

**Picture it:** a thermostat set to 25 degrees measures and switches on and off until the room is 25; you don't say "run for another ten minutes".
:::

**At a glance:**

```mermaid
flowchart LR
  U[kubectl apply] --> API[API server]
  API --> E[(etcd)]
  CM[Controller manager] -->|creates Pods| API
  S[Scheduler] -->|picks a node| API
  K[kubelet on the node] -->|runs containers| P[Pod]
  API --> K
  C[Client] --> I[Ingress / Gateway] --> SV[Service] --> P
```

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

## 1. What Kubernetes solves

**Key idea:** Docker runs containers on one machine; Kubernetes operates many containers across many machines and keeps pulling reality back to what you declared.

| Docker/Compose on one machine | Kubernetes |
| --- | --- |
| `restart: always` on one host | A dead pod or a dead node gets recreated elsewhere |
| Scale by hand | `replicas` and the HorizontalPodAutoscaler |
| Call each other by Compose service name | Service + internal DNS, only to ready pods |
| Update: stop, then start | Rolling update, rollback by revision |

Production is **declarative**: YAML in Git, `kubectl apply -f` or GitOps (Argo CD, Flux); controllers run a **reconcile loop** to pull reality towards the desired state.

::::deep[Imperative commands and the reconcile loop]
- **Imperative** (commands): `kubectl run`, `kubectl scale`: handy for trying things, but nobody knows which command produced the cluster's current state.
- Kubernetes also spreads load, rolls out updates, delivers configuration and scales the number of copies.
- No "command" gets lost: a node dying at midnight means the controller sees missing pods and creates replacements. The desired state lives in the API server.
::::

## 2. Architecture: who does what

**Key idea:** everything goes through the API server and is stored in etcd; the other components just watch the API server and react.

| Component | Where | Job |
| --- | --- | --- |
| kube-apiserver | control plane | The only door to read/write, RBAC |
| etcd | control plane | Holds the whole state (Raft) |
| kube-scheduler | control plane | Picks a node for each pod |
| kube-controller-manager | control plane | Runs the controllers |
| kubelet | every node | Runs containers, probes, reports status |
| kube-proxy | every node | Network rules so a Service IP reaches pods |

`kubectl apply -f deployment.yaml` → stored in etcd → controllers create Pods → the scheduler assigns nodes → the kubelet runs containers.

::::deep[Each component in detail, and the path of an apply]
- kube-apiserver also handles authentication and authorization (RBAC). etcd is a Raft-replicated key-value store. Nodes do the heavy lifting: pull images, run containers, report status.
- kube-scheduler picks a node for unscheduled pods, based on requests, affinity, taints.
- kube-controller-manager runs the controllers: Deployment, ReplicaSet, Node, Job...
- The kubelet takes assigned pods and calls the container runtime (containerd). kube-proxy programs iptables/IPVS/nftables rules.

| Step | Who | What |
| --- | --- | --- |
| 1 | API server | Validates and stores the Deployment in etcd |
| 2 | Controllers | The Deployment creates a ReplicaSet; the ReplicaSet creates the Pods (no node yet) |
| 3 | Scheduler | Assigns each Pod to a node with room for its `requests` |
| 4 | kubelet | Pulls the image, creates containers, runs probes; once ready the pod joins the Service's endpoints |
::::

## 3. Workloads: Pods, Deployments and the rest

**Key idea:** you almost never create Pods directly; pick the workload by whether pods hold state or run to completion.

A **Pod** is one or a few containers sharing an IP, ports and volumes. Pods don't "come back": you get a **new** Pod with a new IP, so never store a pod's IP.

| Kind | Used for | Traits |
| --- | --- | --- |
| Deployment | APIs, stateless workers | interchangeable pods |
| StatefulSet | Kafka, databases | fixed names `kafka-0`, `kafka-1`, one disk per pod |
| DaemonSet | log agents, monitoring | exactly one pod per node |
| Job / CronJob | migrations, batch | runs to completion; `concurrencyPolicy: Forbid` against overlap |

::::deep[Multiple containers per Pod, ReplicaSets and restartPolicy]
- Deployment: random pod names. StatefulSet (ZooKeeper too): one PersistentVolumeClaim per pod, ordered startup. CronJob for scheduled jobs.
- Several containers in a Pod only when they're tightly coupled (a sidecar proxy, a log shipper). One Deployment per service; never put two services in one Pod.
- A **ReplicaSet** keeps exactly N pods; a **Deployment** manages ReplicaSets for rolling updates and rollback (`kubectl rollout undo`).

:::til[Pods in a Deployment always have restartPolicy Always]{level=junior}
A Deployment only accepts `restartPolicy: Always`: the container restarts whatever its exit code. Jobs use `OnFailure` or `Never`, with `backoffLimit` to cap retries.
:::
::::

## 4. Services, DNS and the way in from the Internet

**Key idea:** a Service gives a stable name and virtual IP to pods matching its `selector` that are ready; the Service type decides who can call it.

| Type | Who can call | Notes |
| --- | --- | --- |
| `ClusterIP` (default) | inside the cluster only | DNS `order-service.shop.svc.cluster.local` |
| `NodePort` | anyone reaching a node IP | same port (30000–32767) on every node |
| `LoadBalancer` | the Internet | the cloud provisions a dedicated L4 load balancer |
| Headless (`clusterIP: None`) | inside the cluster | DNS returns pod IPs (`kafka-0.kafka`) |

An **Ingress** is HTTP routing rules (host, path, TLS) enforced by an Ingress controller: one load balancer for a dozen services. The **Gateway API** is its successor, separating the `Gateway` (platform) from `HTTPRoute` (service teams).

"The Service has no endpoints" almost always means the `selector` doesn't match the pods' `labels`, or every pod fails readiness.

::::deep[Manifests: a Service, an Ingress and an HTTPRoute for the same service]
- `ClusterIP`: in the same namespace just `order-service`. `NodePort` uses the default range. `LoadBalancer` can also face an internal network. StatefulSets use a headless Service to call each pod.
- Ingress controllers: Traefik, HAProxy, F5's NGINX, a cloud controller. The Gateway API supports weighted traffic splitting for canaries.
- The Kubernetes community's ingress-nginx project stopped being maintained in 2026, so new projects should pick the Gateway API or a controller that is still maintained.

```yaml
apiVersion: v1
kind: Service
metadata: { name: order-service, namespace: shop }
spec:
  type: ClusterIP
  selector: { app: order-service }        # must match the labels in the Deployment's template
  ports: [{ name: http, port: 80, targetPort: 8080 }]
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata: { name: shop, namespace: shop }
spec:
  ingressClassName: traefik
  tls: [{ hosts: [api.shop.vn], secretName: shop-tls }]
  rules:
    - host: api.shop.vn
      http:
        paths:
          - path: /orders
            pathType: Prefix
            backend: { service: { name: order-service, port: { number: 80 } } }
---
# Same meaning with the Gateway API (the "public" Gateway is created by the platform team)
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata: { name: orders, namespace: shop }
spec:
  parentRefs: [{ name: public, namespace: infra }]
  hostnames: [api.shop.vn]
  rules:
    - matches: [{ path: { type: PathPrefix, value: /orders } }]
      backendRefs:
        - { name: order-service, port: 80, weight: 90 }
        - { name: order-service-canary, port: 80, weight: 10 }
```

kube-proxy isn't a proxy in the sense of receiving and forwarding requests: it only installs NAT rules in the kernel, so a ClusterIP Service is L4 and doesn't retry or understand HTTP. Balancing is per connection: clients holding long connections (gRPC, HTTP/2, keep-alive pools) can pile onto one pod; then you need client-side load balancing or a service mesh.
::::

## 5. ConfigMaps and Secrets

**Key idea:** keep config out of the image so one image runs everywhere; a Secret is by default just base64 in etcd.

| Into the pod via | When the ConfigMap changes |
| --- | --- |
| Environment variables (`envFrom`) | Read only at container start |
| Files via a volume | The kubelet updates them after a while (usually under a minute), except with `subPath` |

Changing a ConfigMap doesn't restart pods; put its hash into a pod template annotation (Helm and Kustomize do this) so every change is a rollout.

:::pitfall[Base64 in a Secret is not encryption]{level=mid}
`echo cGFzc3dvcmQ= | base64 -d` prints `password` immediately. Real protection is RBAC, etcd encryption and an external secret store; base64 only exists so binary data fits.
:::

::::deep[Protecting Secrets, and how Spring Boot reads config]
- Secrets: enable etcd encryption at rest, restrict who can `get secrets` with RBAC, or pull them from an external store (Vault, AWS Secrets Manager via the External Secrets Operator / CSI driver). Never commit Secret YAML to Git, base64 or not.
- Anyone who can read Secrets in the namespace (or read etcd, or an etcd backup) has the password.
- ConfigMaps for ordinary config, Secrets for sensitive values.
- Spring Boot reads both: environment variables like `SPRING_DATASOURCE_URL`, or `spring.config.import=configtree:/etc/config/` to turn each file into a property.
::::

## 6. Resources, QoS and autoscaling

**Key idea:** `requests` is what the node reserves (the scheduler packs by it, the HPA divides by it), `limits` is the hard ceiling; without `requests` CPU-based HPA can't work.

| Over `limits` | Result |
| --- | --- |
| Memory | The kernel kills the process: `OOMKilled`, exit code 137 |
| CPU | **Throttled** (CFS quota), p99 shoots up; many teams set only a memory limit |

The JVM reads cgroup limits; set `-XX:MaxRAMPercentage=75` to leave room off-heap ([the JVM in containers](/en/posts/docker-cho-spring-boot)). A node short on RAM evicts by **QoS class**: `BestEffort` first, then `Burstable`, `Guaranteed` last.

The **HPA** (Horizontal Pod Autoscaler) computes the desired pod count:

```
desired = ceil( currentReplicas × currentMetric / targetMetric )
```

CPU utilization is relative to **requests** (request 500m, using 450m is 90%); a ratio within 10% changes nothing, and scale-down waits 5 minutes.

:::tradeoff[Autoscale on CPU or on queue length]{level=senior}
- **CPU**: built in, fits APIs; poor fit for I/O-bound services, and JVM startup burns CPU, making the HPA think it needs more pods.
- **Queue length, consumer lag** (KEDA, external metrics): tracks a worker's real load but adds a dependency; with Kafka useful pods can't exceed partitions.
- Both lag a sudden spike: keep `minReplicas` high enough for baseline load and scale ahead of known peaks.
:::

::::deep[QoS, HPA details and the limits of autoscaling]
- The heap leaves room for metaspace, thread stacks and off-heap buffers.
- `BestEffort` means nothing set; `Guaranteed` means every container has requests = limits for both CPU and memory.
- The default tolerance 0.1 avoids flapping. Stabilization window: take the highest recommendation from the last 5 minutes, so it doesn't shrink and grow back repeatedly.
- CPU/memory need metrics-server; queue depth or Kafka lag need custom/external metrics (Prometheus Adapter, KEDA). Requests per second is another option.
- I/O-bound services: low CPU yet overloaded. A JVM pod takes tens of seconds to start.
::::

## 7. Debugging a failing pod

**Key idea:** go in order `get` → `describe` (read the Events) → `logs` (including `--previous`) → `exec`/`port-forward`.

| Symptom | Usual causes | Where to look |
| --- | --- | --- |
| `Pending` | no node has enough for the requests | Events `FailedScheduling` |
| `ImagePullBackOff` | wrong tag, missing `imagePullSecrets` | Events |
| `CrashLoopBackOff` | bad config, liveness killing it | `logs --previous`, exit code |
| `OOMKilled` (exit 137) | heap + off-heap > limit | `describe` → Last State |
| `0/1 READY` | readiness on the wrong path/port | Events `Readiness probe failed` |
| Service connection errors | `selector` doesn't match `labels`, wrong `targetPort` | endpointslices |

:::pitfall[A liveness probe turns a slow-starting app into CrashLoopBackOff]{level=mid}
Spring Boot needs 40 seconds to start, liveness checks from second 10 and restarts after 3 failures: the pod never comes up. Use a `startupProbe`; details in the post on [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
:::

::::deep[Full symptom table and debug commands]
| Symptom | Meaning | Usual causes | Where to look |
| --- | --- | --- | --- |
| `Pending` | not scheduled to a node | no node has enough for the requests, a taint without toleration, an unbound PVC | `describe pod` → Events `FailedScheduling` |
| `ImagePullBackOff` / `ErrImagePull` | can't pull the image | wrong name/tag, private registry without `imagePullSecrets`, no image for the node's CPU architecture | Events |
| `CrashLoopBackOff` | the container starts and exits, repeatedly, with back-off growing to 5 minutes | bad config, no DB connection at startup, wrong command, liveness killing it | `logs --previous`, exit code in `describe` |
| `OOMKilled` (exit 137) | over the memory limit | heap + off-heap bigger than the limit | `describe` → Last State |
| `Running` but `0/1 READY` | readiness failing | health endpoint wrong path/port, a dependency not ready | Events `Readiness probe failed` |
| Service connection errors | the Service has no endpoints | `selector` doesn't match `labels`, wrong `targetPort` | `kubectl get endpointslices -l kubernetes.io/service-name=...` |

With liveness killing it, the logs just show startup until SIGTERM; liveness only runs after startup succeeds.

```bash
kubectl get pods -n shop -o wide                    # status, node, IP, restart count
kubectl describe pod order-service-7c9f-abcde -n shop   # Events at the bottom: the real reason is here
kubectl logs order-service-7c9f-abcde -n shop --previous  # logs of the run that just died
kubectl logs deploy/order-service -n shop -f --since=10m
kubectl get events -n shop --sort-by=.lastTimestamp
kubectl exec -it order-service-7c9f-abcde -n shop -- sh   # distroless images have no shell:
kubectl debug -it order-service-7c9f-abcde -n shop --image=busybox --target=app
kubectl port-forward svc/order-service 8080:80 -n shop    # call the service from your machine
kubectl top pods -n shop                             # real CPU/memory (needs metrics-server)
kubectl rollout status deploy/order-service -n shop
kubectl rollout undo deploy/order-service -n shop
```

Common exit codes: `1` an application error (read the logs), `137` = 128 + 9 (SIGKILL, usually OOM or killed by liveness), `143` = 128 + 15 (SIGTERM, a normal stop when the pod is deleted).
::::

## Exercises

### Exercise 1: How many pods will the HPA run

A Deployment has 4 pods, each requesting 500m CPU, an HPA target of 70%, `minReplicas: 2`, `maxReplicas: 20`. Work out the pod count the HPA picks when average CPU per pod is 450m, 370m, 100m and 2000m. Write a Java function to help.

::::deep[Solution to Exercise 1]
```java
public class HpaCalc {
    static final double TOLERANCE = 0.1;   // HPA default: within 10% means no change

    /** desired = ceil(current * currentUtil / targetUtil), clamped to [min, max]. */
    static int desired(int current, double avgCpuMillis, double requestMillis, double targetPercent,
                       int min, int max) {
        double utilization = avgCpuMillis / requestMillis * 100;   // % of requests, not limits
        double ratio = utilization / targetPercent;
        if (Math.abs(ratio - 1.0) <= TOLERANCE) return current;
        int want = (int) Math.ceil(current * ratio);
        return Math.max(min, Math.min(max, want));
    }

    public static void main(String[] args) {
        // 4 pods, request 500m, target 70%
        System.out.println("avg 450m/pod -> " + desired(4, 450, 500, 70, 2, 20));  // 90% -> ceil(4*1.2857)=6
        System.out.println("avg 370m/pod -> " + desired(4, 370, 500, 70, 2, 20));  // 74% -> 5.7% off, keep 4
        System.out.println("avg 100m/pod -> " + desired(4, 100, 500, 70, 2, 20));  // 20% -> ceil(1.14)=2
        System.out.println("avg 2000m/pod -> " + desired(4, 2000, 500, 70, 2, 20)); // 400% -> 23 -> clamp 20
    }
}
```

Run `java HpaCalc.java` (JDK 21):

```
avg 450m/pod -> 6
avg 370m/pod -> 4
avg 100m/pod -> 2
avg 2000m/pod -> 20
```

Two things the exercise doesn't model: shrinking from 4 to 2 only happens after the 5-minute stabilization window; and 2000m per pod is only possible without a CPU limit or with a limit ≥ 2000m, so "400%" signals requests set far below real usage.
::::

### Exercise 2: The Service doesn't answer

You deploy `payment-service`. The pod is `Running 1/1`, but calling `http://payment-service/actuator/health` from another pod gives `Connection refused`. List the checks in order.

::::deep[Solution to Exercise 2]
1. `kubectl get endpointslices -l kubernetes.io/service-name=payment-service`: no addresses → the Service's `selector` doesn't match the pod's `labels` (a typo like `app: payment` vs `app: payment-service`), or the pod isn't ready.
2. Endpoints exist but still refused → the Service's `targetPort` differs from the port the app actually listens on (8080 vs 8081), or the app listens on `127.0.0.1` instead of `0.0.0.0`.
3. Check directly: `kubectl port-forward pod/<pod> 8080:8080` and call it; if that works the problem is the Service, if not it's the app.
4. Different namespace: you must call `payment-service.<namespace>`; a blocking NetworkPolicy usually shows as a timeout rather than refused.
5. Once fixed, add this to the pipeline: a smoke test through the Service after deploying.
::::

## Remember

- [ ] Explain desired state and the reconcile loop with a node dying.
- [ ] Say what the API server, etcd, scheduler, controller manager, kubelet and kube-proxy each do.
- [ ] Pick the right Deployment, StatefulSet, DaemonSet, Job and Service type.
- [ ] Tell requests from limits: OOMKilled, throttling, the HPA.
- [ ] Know a Secret is just base64 and ConfigMap env vars don't update.
- [ ] Debug Pending, ImagePullBackOff, CrashLoopBackOff and OOMKilled with commands in the right order.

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
