---
title: "Kubernetes for backend developers: architecture, Pods, Services, ConfigMaps, autoscaling and debugging failing pods"
description: "A Spring Boot pod needs 40 seconds to start and gets restarted at second 30, every time. Following it shows how Kubernetes keeps the number of pods, how to set probes and requests, and how a request from outside reaches a pod."
date: 2026-11-19
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, pod, service, hpa, configmap, debugging]
---

:::summary
You declare how many pods you want and what they look like, and Kubernetes keeps comparing that with what is running and corrects it. When a pod fails, read the Events in `kubectl describe` and the log of the previous run; `kubectl get pods` can't tell you the reason. For Spring Boot, add a `startupProbe` for the slow start, set `requests`, and call other services through a Service, because a pod's IP changes every time it is created again.
:::

::::sheet
### Desired state in Kubernetes
You declare the state you want in YAML, and controllers keep comparing it with reality and correct the difference. When a node dies, they create replacement pods.

```mermaid
flowchart TD
  Y["YAML in Git"] -->|"kubectl apply"| A["API server stores in etcd"]
  A --> C["Controller compares desired vs actual"]
  C -->|"pod missing"| P["Create a new pod"]
  P --> C
```

### Components of a Kubernetes cluster
Every change goes through the API server, which stores it in etcd. The other components watch the API server and do their own part.

| Component | Job |
| --- | --- |
| API server | Takes every read and write, checks RBAC |
| etcd | Stores all cluster state, replicated with Raft |
| Scheduler | Picks a node by requests, taints |
| kubelet (every node) | Runs containers, probes, reports status |

### Pods and workload types
A **pod** has its own IP, but when it dies its replacement gets a different one. Pods are normally created through a workload.

- A Deployment runs stateless APIs with rolling updates
- A StatefulSet gives each pod its own name (`kafka-0`) and volume
- A DaemonSet runs one pod per node, like a log agent
- Jobs and CronJobs run work that finishes, like migrations

### Services, Ingress and the Gateway API
A **Service** has a stable name and IP and sends requests only to ready pods. An Ingress or the Gateway API routes internet requests to Services by host and path.

```mermaid
flowchart TD
  I["Internet"] --> G["Ingress or Gateway API"]
  G -->|"host, path"| S["ClusterIP Service"]
  S --> P1["Ready pod"]
  S --> P2["Ready pod"]
```

### requests, limits and HPA
**requests** are reserved resources, used to pick a node and compute the HPA's CPU %. **limits** are the maximum. The HPA computes `desired = ceil(current × metric / target)`.

| | Used for | When exceeded |
| --- | --- | --- |
| `requests` | Scheduling, HPA CPU % | Keeps running, evicted sooner if RAM runs low |
| Memory `limits` | Maximum RAM | `OOMKilled`, exit 137 |
| CPU `limits` | Maximum CPU | Slowed down (throttled), p99 rises |

### Debugging a broken pod
Run `get`, `describe` to read the Events, `logs --previous`, then `exec`. Each status has a few familiar causes.

- `Pending`: no node has enough free resources for the `requests`
- `ImagePullBackOff`: wrong tag or missing `imagePullSecrets`
- `CrashLoopBackOff`: bad app config or liveness starting too early
- `0/1 READY`: readiness on the wrong path or port

### Remember
- Never store a pod's IP; call through a Service.
- Secrets are just base64, not encryption.
- Env vars from a ConfigMap don't update on their own.
- When Spring Boot starts slowly, use a `startupProbe`.
### Interview points
- How do a Deployment and a Service differ? → A Deployment keeps the pod count; a Service gives a stable address.
- How do requests and limits differ? → requests are for picking a node; limits are the maximum.
- How do you investigate CrashLoopBackOff? → Check Events, `logs --previous` and the exit code.
### Common mistakes
- Checking only `kubectl get pods`, when the cause is in Events and previous logs.
- Leaving out `requests`, so scheduling is blind and CPU-based HPA fails.
- A Service with no endpoints because its `selector` doesn't match the pod `labels`.
::::

Your service takes 40 seconds to start. The liveness probe checks from second 10, every ten seconds, and after three failures the container counts as dead. So at second 30 it is restarted, and the app never finishes starting. `kubectl get pods` only says `CrashLoopBackOff`, and `kubectl logs` is almost empty.

## Finding why a pod fails with kubectl describe and logs

**Read the Events in `kubectl describe` and the log of the run that just died with `--previous`. These two are enough for most cases.**

```bash
kubectl describe pod <pod> -n shop        # Events at the bottom: the real reason
kubectl logs <pod> -n shop --previous     # logs from the run that just died
kubectl get endpointslices -l kubernetes.io/service-name=order-service -n shop
kubectl port-forward svc/order-service 8080:80 -n shop
kubectl rollout undo deploy/order-service -n shop
```

| Sign | Usually means |
| --- | --- |
| Exit code 1 | The app itself failed |
| Exit code 137 | It was killed, for using too much memory or not stopping in time |
| `Pending` | No node could take it, Events say why |
| `ImagePullBackOff` | Wrong tag, or the cluster has no permission to pull the image |

## What the API server, controllers, scheduler and kubelet do

**You submit a description, such as 3 pods running this image, and Kubernetes makes it true and keeps it true.**

```mermaid
flowchart LR
  U["kubectl apply"] --> API["API server + etcd"]
  API --> CM["Controller: keep N pods"]
  API --> S["Scheduler: pick a node"]
  S --> K["kubelet runs containers"]
  C["Client"] --> I["Ingress / Gateway"] --> SV["Service"] --> P["Ready pod"]
```

A pod is one or a few containers that run together and share an IP.

1. The API server receives the description and stores it in etcd.
2. Controllers compare what exists with what you described and create what is missing.
3. The scheduler picks a machine (node) for each pod.
4. The kubelet on that machine runs the container, calls the probes and restarts the container.

When a node dies, its pods are created again elsewhere with new IPs, so never write a pod's IP down.

## Configuring probes, requests and limits in a Deployment

**For an app that starts slowly, add a `startupProbe`: liveness only runs once the app is up.**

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

| Probe | The question it answers | On failure |
| --- | --- | --- |
| `startupProbe` | Is the app up yet? At most 30 tries, 2 seconds apart, so 60 seconds | |
| `livenessProbe` | Is the app still running? | Restarts the container |
| `readinessProbe` | Can the pod take requests? | Stops sending requests, no restart |

Don't let liveness check the database, or a slow database gets every pod restarted at once.

`requests` is the amount reserved, which the scheduler uses to pick a node. `limits` is the maximum:

- Over the memory limit, the container is killed with `OOMKilled`.
- Over the CPU limit, it is only slowed down (throttling), and p99 rises for no obvious reason. That is why the file above sets no CPU limit.

## How a Service and an Ingress route requests to pods

**A Service gives a group of pods one fixed name and spreads requests over pods that match its `selector` and are ready.**

If you can't reach a Service, look at `endpointslices`. An empty list usually means the `selector` doesn't match the `labels`, or no pod is ready.

`ClusterIP` only works from inside the cluster. To open it to the internet, put an Ingress or a Gateway in front, see [part 2](https://steelreed.com/en/posts/kubernetes-cho-backend-dev-phan-2/), which also covers ConfigMaps and Secrets.

## Choosing a Deployment, StatefulSet, DaemonSet or Job, and the HPA

**Choose by whether pods can replace each other. For a Deployment, let the HPA set the number of pods by load.**

| Kind | Use when | Example |
| --- | --- | --- |
| Deployment | All pods are alike | APIs, workers |
| StatefulSet | Each pod needs its own name and disk | Kafka, databases |
| DaemonSet | Exactly one pod per node | Log collection agent |
| Job | Runs once and ends | Migrations |

The HPA computes `ceil(pods × current level / target)`. CPU is a percentage of `requests`, so without `requests` the HPA can't compute it.

## Exercises

### Exercise 1: Calculate how many pods the HPA will run

The AI configures 4 pods, a CPU request of 500m, an HPA target of 70%, `minReplicas: 2` and `maxReplicas: 20`, and writes "enough for any spike". Work out the number of pods when the average CPU per pod is 450m, 370m, and then 2000m. Is "enough for any spike" true?

::::deep[Solution to Exercise 1]
450m is 90% of the request, and `ceil(4 × 90/70)` gives 6 pods.

370m is 74%. When the difference from the target is under 10%, the HPA ignores it and keeps 4 pods.

2000m is 400%, which works out to 23 and is capped at 20. The 400% also tells you the request is far below the real load.

The claim is wrong. The HPA only notices the load after a few dozen seconds, and a JVM pod needs tens of seconds more to be ready. Keep `minReplicas` high enough for the base load and scale up before peak hours. For a worker that reads a queue, scale by the number of waiting messages (with KEDA), because its CPU doesn't show how much work is waiting.
::::

### Exercise 2: Calling a Service gives Connection refused

The `payment-service` pod is `Running 1/1`, but calling `http://payment-service/actuator/health` from another pod gives `Connection refused`. In what order do you check?

::::deep[Solution to Exercise 2]
1. `kubectl get endpointslices -l kubernetes.io/service-name=payment-service`. If it is empty, the `selector` and `labels` don't match, or the pod isn't ready.
2. If there are endpoints and it is still refused, check that `targetPort` is the port the app listens on, and that the app isn't listening on `127.0.0.1` only.
3. Run `kubectl port-forward pod/<pod> 8080:8080` and call it. If that works, the problem is in the Service; if not, it is in the app.
4. From another namespace you have to call `payment-service.<namespace>`. A NetworkPolicy that blocks traffic usually shows up as a timeout and rarely as refused.
::::

## Useful phrases for interviews

- "Kubernetes is declarative: controllers keep reconciling the actual state towards what we declared."
- "Pods are cattle, not pets; we never rely on a pod's IP."
- "A Service only routes to ready pods, so readiness decides who gets traffic."
- "We expose public HTTP APIs through a Gateway, not one load balancer per service."
- "CPU utilization in the HPA is relative to requests, so wrong requests mean wrong scaling."
- "Exit code 137 means SIGKILL, usually the OOM killer or a failing liveness probe."
- "A Secret is base64, not encryption; we keep the real secrets in Vault."
- "First thing I run on a broken pod is describe, then logs with --previous."
