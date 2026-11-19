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

Backend developers don't need to run the cluster, but they do need to read manifests, know how a request gets from the Internet to a pod, and debug their own pod when it won't run. This post covers that core. Deploying without dropping requests (probes, rolling updates, PodDisruptionBudgets) is in the post on [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

:::summary
- Kubernetes runs on **desired state**: you declare YAML, and controllers keep comparing it with reality and fixing the difference (a dead pod gets replaced).
- The control plane (API server, etcd, scheduler, controller manager) decides; each node runs a kubelet for containers and kube-proxy for Service networking.
- A Pod is the smallest unit, with its own IP, but **temporary**; a Deployment keeps the pod count, a Service gives a stable address pointing at **ready** pods.
- Getting out of the cluster: a `LoadBalancer` per service, or an Ingress/Gateway API as one entry point routing by host and path.
- `requests` drive scheduling and are the HPA's baseline, `limits` are the ceiling: exceed memory and you're OOMKilled (exit 137), exceed CPU and you're throttled.
- A Secret is only base64, not encryption. Environment variables from a ConfigMap don't update when the ConfigMap changes.
- #1 debugging trap: only looking at `kubectl get pods`. The answer is usually in `kubectl describe` (Events) and `kubectl logs --previous`.

**Picture it:** Kubernetes is like a thermostat: you set 25 degrees (desired state) and it measures and switches on and off until the room is 25, rather than you saying "run for another ten minutes".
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

**Key idea:** Docker runs containers on one machine; Kubernetes operates many containers across many machines: replacing dead containers, spreading load, rolling out updates, delivering configuration and scaling the number of copies.

- **Imperative** (commands): `kubectl run`, `kubectl scale` — handy for trying things, but nobody knows which command produced the cluster's current state.
- **Declarative**: YAML in Git, applied with `kubectl apply -f` or synced by GitOps (Argo CD, Flux). This is the production way.
- **Reconcile loop**: each controller reads the desired state from the API server, looks at the real state, takes one step closer, and repeats. No "command" gets lost: a node dying at midnight means the controller sees missing pods and creates replacements.

| Docker/Compose on one machine | Kubernetes |
| --- | --- |
| `restart: always` on one host | A dead pod or a dead node gets recreated elsewhere |
| Scale by hand | `replicas` and the HorizontalPodAutoscaler |
| Call each other by Compose service name | Service + internal DNS, only to ready pods |
| Update: stop, then start | Rolling update, rollback by revision |

## 2. Architecture: who does what

**Key idea:** everything goes through the API server and is stored in etcd; the other components just "watch" the API server and react. Nodes do the heavy lifting: pull images, run containers, report status.

| Component | Where | Job |
| --- | --- | --- |
| kube-apiserver | control plane | the only door to read/write state, authentication, authorization (RBAC) |
| etcd | control plane | a Raft-replicated key-value store holding the whole cluster state |
| kube-scheduler | control plane | picks a node for unscheduled pods, based on requests, affinity, taints |
| kube-controller-manager | control plane | runs the controllers: Deployment, ReplicaSet, Node, Job... |
| kubelet | every node | takes assigned pods, calls the container runtime (containerd), runs probes, reports status |
| kube-proxy | every node | programs iptables/IPVS/nftables rules so a Service IP reaches pods |

The path of `kubectl apply -f deployment.yaml`:

1. The API server validates and stores the Deployment in etcd.
2. The Deployment controller creates a ReplicaSet; the ReplicaSet controller creates the Pods (no node yet).
3. The scheduler assigns each Pod to a node with enough room for its `requests`.
4. The kubelet on that node pulls the image, creates containers, runs probes; once the pod is ready it joins the Service's endpoints.

## 3. Workloads: Pods, Deployments and the rest

**Key idea:** you almost never create Pods directly. Stateless services use a Deployment; per-replica identity and disks need a StatefulSet; run-to-completion work uses a Job/CronJob.

- **Pod**: one or a few containers sharing an IP, ports and volumes. Pods don't "come back": deleted or on a dead node, you get a **new** Pod with a new IP, so never store a pod's IP.
- Several containers in a Pod only when they're tightly coupled (a sidecar proxy, a log shipper). One Deployment per service; never put two services in one Pod.
- A **ReplicaSet** keeps exactly N pods; a **Deployment** manages ReplicaSets for rolling updates and rollback (`kubectl rollout undo`).

| Kind | Used for | Traits |
| --- | --- | --- |
| Deployment | APIs, stateless workers | interchangeable pods, random names |
| StatefulSet | Kafka, databases, ZooKeeper | fixed names `kafka-0`, `kafka-1`, one PersistentVolumeClaim per pod, ordered startup |
| DaemonSet | log agents, monitoring agents | exactly one pod per node |
| Job / CronJob | migrations, batch, scheduled jobs | runs to completion; CronJob has `concurrencyPolicy: Forbid` against overlap |

:::til[Pods in a Deployment always have restartPolicy Always]{level=junior}
A Deployment only accepts `restartPolicy: Always`: the container restarts whatever its exit code. Jobs use `OnFailure` or `Never`, with `backoffLimit` to cap retries.
:::

## 4. Services, DNS and the way in from the Internet

**Key idea:** a Service gives a stable name and virtual IP and load-balances to pods matching its `selector` that are ready. The Service type decides who can call it: only inside the cluster, through a node port, or through a cloud load balancer.

| Type | Who can call | Notes |
| --- | --- | --- |
| `ClusterIP` (default) | inside the cluster only | call via DNS `order-service.shop.svc.cluster.local`; in the same namespace just `order-service` |
| `NodePort` | anyone who can reach a node IP | opens the same port (default range 30000–32767) on every node |
| `LoadBalancer` | the Internet or an internal network | the cloud provisions a dedicated L4 load balancer for that Service |
| Headless (`clusterIP: None`) | inside the cluster | DNS returns pod IPs directly; StatefulSets use it to call `kafka-0.kafka` |

- An **Ingress** is a set of HTTP routing rules (host, path, TLS); it needs an **Ingress controller** (Traefik, HAProxy, F5's NGINX, a cloud controller) to enforce them. One load balancer for a dozen services instead of one each.
- The **Gateway API** is Ingress's successor: it separates the `Gateway` (owned by the platform team) from `HTTPRoute` (owned by service teams) and supports weighted traffic splitting for canaries. The Kubernetes community's ingress-nginx project stopped being maintained in 2026, so new projects should pick the Gateway API or a controller that is still maintained.
- A Service only sends to ready pods. "The Service has no endpoints" almost always means the `selector` doesn't match the pods' `labels`, or every pod fails readiness.

::::deep[Manifests: a Service, an Ingress and an HTTPRoute for the same service]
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

**Key idea:** keep configuration out of the image so one image runs in every environment. ConfigMaps for ordinary config, Secrets for sensitive values, but a Secret is by default just base64 in etcd.

- Two ways into a pod: **environment variables** (`envFrom`) or **files** via a volume. Environment variables are read once at container start; files in a volume are updated by the kubelet after a while (usually under a minute), except when mounted with `subPath`.
- Changing a ConfigMap doesn't restart pods. The common fix: put a hash of the ConfigMap into a pod template annotation (Helm and Kustomize do this), so a config change triggers a new rollout.
- Secrets: enable etcd encryption at rest, restrict who can `get secrets` with RBAC, or pull them from an external store (Vault, AWS Secrets Manager via the External Secrets Operator / CSI driver). Never commit Secret YAML to Git, base64 or not.
- Spring Boot reads both: environment variables like `SPRING_DATASOURCE_URL`, or `spring.config.import=configtree:/etc/config/` to turn each file into a property.

:::pitfall[Base64 in a Secret is not encryption]{level=mid}
`echo cGFzc3dvcmQ= | base64 -d` prints `password` immediately. Anyone who can read Secrets in the namespace (or read etcd, or an etcd backup) has the password. Real protection is RBAC, etcd encryption and an external secret store; base64 only exists so binary data fits.
:::

## 6. Resources, QoS and autoscaling

**Key idea:** `requests` is what the node reserves for the pod (the scheduler packs by it, the HPA divides by it), `limits` is the hard ceiling. Without `requests` scheduling is blind and CPU-based HPA can't work.

- Memory over `limits`: the kernel kills the process, the pod shows `OOMKilled`, exit code 137. CPU over `limits`: not killed but **throttled** (CFS quota), and p99 shoots up. Many teams set only a memory limit, no CPU limit.
- The JVM in a container reads cgroup limits; set `-XX:MaxRAMPercentage=75` so the heap leaves room for metaspace, thread stacks and off-heap buffers. See [the JVM in containers](/en/posts/docker-cho-spring-boot).
- The **QoS class** decides who's evicted first when a node runs out of RAM: `BestEffort` (nothing set) first, then `Burstable`, and `Guaranteed` (every container has requests = limits for both CPU and memory) last.

The **HPA** (Horizontal Pod Autoscaler) computes the desired pod count:

```
desired = ceil( currentReplicas × currentMetric / targetMetric )
```

- CPU utilization is relative to **requests**: a pod requesting 500m and using 450m is at 90%.
- A ratio within 10% (default tolerance 0.1) leaves the count unchanged, to avoid flapping.
- Scale-down has a default 5-minute stabilization window: it takes the highest recommendation from the last 5 minutes, so it doesn't shrink and grow back repeatedly.
- CPU/memory need metrics-server; queue depth or Kafka lag need custom/external metrics (Prometheus Adapter, KEDA).

:::tradeoff[Autoscale on CPU or on queue length]{level=senior}
- **CPU**: built in, fits APIs whose CPU rises with requests. Poor fit for services mostly waiting on I/O (low CPU yet overloaded), and JVM startup burns CPU, which makes the HPA think it needs more pods.
- **Requests per second, queue length, consumer lag** (via KEDA or external metrics): tracks a worker's real load; but adds a dependency on the metrics system, and with Kafka the useful pod count can't exceed the partition count.
- Both lag a sudden spike (a JVM pod takes tens of seconds to start): keep `minReplicas` high enough for baseline load and scale ahead of known peaks.
:::

## 7. Debugging a failing pod

**Key idea:** read the status, then go in order `get` → `describe` (read the Events) → `logs` (including `--previous`) → `exec`/`port-forward`. Each failure state has a familiar set of causes.

| Symptom | Meaning | Usual causes | Where to look |
| --- | --- | --- | --- |
| `Pending` | not scheduled to a node | no node has enough for the requests, a taint without toleration, an unbound PVC | `describe pod` → Events `FailedScheduling` |
| `ImagePullBackOff` / `ErrImagePull` | can't pull the image | wrong name/tag, private registry without `imagePullSecrets`, no image for the node's CPU architecture | Events |
| `CrashLoopBackOff` | the container starts and exits, repeatedly, with back-off growing to 5 minutes | bad config, no DB connection at startup, wrong command, liveness killing it | `logs --previous`, exit code in `describe` |
| `OOMKilled` (exit 137) | over the memory limit | heap + off-heap bigger than the limit | `describe` → Last State |
| `Running` but `0/1 READY` | readiness failing | health endpoint wrong path/port, a dependency not ready | Events `Readiness probe failed` |
| Service connection errors | the Service has no endpoints | `selector` doesn't match `labels`, wrong `targetPort` | `kubectl get endpointslices -l kubernetes.io/service-name=...` |

::::deep[Debug commands you'll use most]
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

:::pitfall[A liveness probe turns a slow-starting app into CrashLoopBackOff]{level=mid}
Spring Boot needs 40 seconds to start, liveness starts checking at second 10 and restarts after 3 failures. The pod never finishes starting; the logs just show startup until SIGTERM. Use a `startupProbe` that allows a long startup; liveness only runs after startup succeeds. Details in the post on [deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
:::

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

- Can you explain desired state and the reconcile loop with an example (a node dying)?
- Can you say what the API server, etcd, scheduler, controller manager, kubelet and kube-proxy each do?
- Do you know when to choose a Deployment, StatefulSet, DaemonSet, Job, and which Service type?
- Can you tell requests from limits, and their effect on OOMKilled, throttling and the HPA?
- Can you debug Pending, ImagePullBackOff, CrashLoopBackOff and OOMKilled with the commands in the right order?

## Interview questions

### Junior

:::interview[What is a Pod? Why not run containers directly?]{level=junior}
**A Pod is the smallest unit Kubernetes manages: one or a few containers sharing an IP, ports and volumes, scheduled onto the same node. Kubernetes needs this layer to group tightly coupled containers and attach networking, storage and probes to the group.**

Pods are temporary: a dead one is replaced by a new pod with a new IP. So you call pods through a Service, not by IP, and create them through a Deployment so replacements happen.
:::

:::interview[How do a Deployment and a Service differ?]{level=junior}
**A Deployment handles "how many copies of which version run" (creating, replacing, updating pods); a Service handles "what address do I call" (a stable DNS name and IP, load-balancing to ready pods).**

They're linked by labels: the Service picks pods via its `selector` and knows nothing about the Deployment.
:::

### Mid

:::interview[What ways do you have to expose a service outside the cluster?]{level=mid}
**`NodePort` (a port on every node), `LoadBalancer` (the cloud provisions a load balancer for that service), or Ingress/Gateway API (one shared load balancer routing by host and path to many Services).**

- Public HTTP APIs: Ingress or the Gateway API, terminating TLS there, one IP for many services.
- Non-HTTP protocols (raw TCP, MQTT): `LoadBalancer`, or the Gateway API with a `TCPRoute`.
- `NodePort` is mostly for test environments or when you run your own external load balancer.
- For debugging from your machine use `kubectl port-forward`; don't expose a service just to try it.
:::

:::interview[How do requests and limits differ? What happens if you set them wrong?]{level=mid}
**`requests` is what the node reserves for the container, used by the scheduler to place it and by the HPA as the baseline; `limits` is the ceiling: exceeding memory gets you OOMKilled, exceeding CPU gets you throttled.**

- No requests: the pod is BestEffort, evicted first, nodes get overpacked, CPU-based HPA can't compute.
- Requests too high: wasted capacity, pods Pending because no node has room.
- A low CPU limit: throttling raises p99 even with low average CPU; many teams drop CPU limits and keep memory limits.
- A memory limit close to the heap: the JVM also needs metaspace, thread stacks, direct buffers; use `MaxRAMPercentage` around 75%.
:::

:::interview[You changed a ConfigMap but the app still runs the old config. Why?]{level=mid}
**Because the config was injected as environment variables, which are read only when the container starts; Kubernetes doesn't restart pods when a ConfigMap changes.**

- Mounted as a volume, the files do update after a while (not with `subPath`), but the app still has to re-read them.
- The standard fix: put a hash of the ConfigMap content into a pod template annotation (Helm/Kustomize), so a config change is a new rollout with history and rollback.
- Or use immutable, versioned ConfigMaps (`app-config-v42`).
:::

### Senior

:::interview[A pod is in CrashLoopBackOff. How do you investigate?]{level=senior}
**The container keeps starting and exiting; find why it exits from the exit code and the previous run's logs, then tell an application error apart from Kubernetes killing it.**

1. `kubectl describe pod`: Last State, exit code, Events (liveness failing? OOMKilled?).
2. `kubectl logs --previous`: the stack trace of the run that died.
3. Exit 1: an application error (missing env var, no DB connection, wrong profile). Exit 137 + OOMKilled: over memory. Exit 137 without OOM and Events showing liveness failures: liveness killing it, missing a startup probe.
4. No logs at all: wrong `command`/`args`, an image for the wrong architecture, a file without execute permission.
5. Need to look inside: `kubectl debug` with a tooling image, or temporarily set the command to `sleep` to inspect the environment.
:::

:::interview[CPU-based HPA for a Spring Boot service keeps flapping and adds pods on every deploy. Why, and how do you fix it?]{level=senior}
**JVM startup burns CPU (JIT, class loading), so new pods look overloaded, the HPA adds pods, and those new pods burn CPU too. Requests set too low make the utilization percentage swing wildly as well.**

- Set requests to real steady-state usage so the percentage means something.
- Configure the HPA `behavior`: a scale-up stabilization window and a cap on pods added per minute.
- Cut startup CPU: CDS/AppCDS, CRaC or a native image where it fits; only become ready once warmed up.
- Consider a metric that tracks real load better than CPU: requests per second per pod, queue length.
:::

:::interview[Why aren't Kubernetes Secrets safe enough on their own, and how do you manage secrets?]{level=senior}
**By default a Secret is just base64 in etcd: anyone who can read etcd, an etcd backup, or `get secrets` in the namespace has the real value.**

- Enable encryption at rest for etcd (ideally with a KMS), minimal RBAC on `secrets`, and don't mount ServiceAccount tokens into pods that don't need them.
- Pull secrets from a dedicated store (Vault, AWS Secrets Manager, GCP Secret Manager) via the External Secrets Operator or the Secrets Store CSI driver, with rotation and audit.
- Never commit Secret YAML to Git; with GitOps, use Sealed Secrets or SOPS so only encrypted values are stored.
- The app must not log sensitive config values, and `/actuator/env` must mask them (Spring Boot 3 defaults to `management.endpoint.env.show-values=never`).
:::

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
