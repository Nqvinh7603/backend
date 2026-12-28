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

Your service needs 40 seconds to start. The liveness probe starts asking at second 10, asks every ten seconds, and after three misses it treats the container as dead. So at second 30 the container is restarted, the next time goes just like the last, and it never manages to come up.

From the outside you don't see much. `kubectl get pods` says `CrashLoopBackOff`. `kubectl logs` is almost empty, because it shows the container that was restarted a moment ago.

## Ask in the right place and it answers

```bash
kubectl describe pod <pod> -n shop        # Events at the bottom: the real reason
kubectl logs <pod> -n shop --previous     # logs from the run that just died
kubectl get endpointslices -l kubernetes.io/service-name=order-service -n shop
kubectl port-forward svc/order-service 8080:80 -n shop
kubectl rollout undo deploy/order-service -n shop
```

The first two commands are enough for most cases. `describe` has an Events section at the bottom, and there you will find `Liveness probe failed`. `--previous` shows the log of the run that just died. Look at the exit code too: 1 means the app failed by itself, 137 means it was killed, for using too much memory or not stopping in time.

If a pod stays in `Pending`, the Events say why no machine has taken it. `ImagePullBackOff` is usually a wrong tag, or a cluster that isn't allowed to pull the image.

## Who restarted the container

Nobody typed a command. With Kubernetes you don't order a container to run, you hand in a declaration: I want 3 pods like this. A pod is one or a few containers that travel together and share an IP. The API server takes the declaration and stores it in etcd. From then on, controllers keep comparing what exists with what was declared, and create whatever is missing.

```mermaid
flowchart LR
  U["kubectl apply"] --> API["API server + etcd"]
  API --> CM["Controller: keep N pods"]
  API --> S["Scheduler: pick a node"]
  S --> K["kubelet runs containers"]
  C["Client"] --> I["Ingress / Gateway"] --> SV["Service"] --> P["Ready pod"]
```

The scheduler picks a machine (a node) for each pod, and the kubelet on that machine runs the containers and asks the probes. It was the kubelet that restarted your container, exactly as the declaration told it to.

It is also why, when a node dies in the middle of the night, the pods are created again on another node and nobody has to get up. A new pod has a new IP, so don't write a pod's IP down anywhere.

## Fix the declaration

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

`startupProbe` asks up to 30 times, 2 seconds apart, which gives the app 60 seconds. Liveness doesn't run during that time. Liveness should only ask whether the app is alive. If you connect it to the database, then on the day the database is slow, all your pods restart together. Readiness decides whether requests are sent to the pod yet, and missing it doesn't kill anything.

`requests` are the resources set aside, and the scheduler uses them to choose a node. `limits` are the ceiling. Above the memory ceiling the container is killed with `OOMKilled`. Above the CPU ceiling it is only slowed down, and you see p99 go up without knowing why. That is why the file above has a ceiling for memory and leaves CPU open.

## From the internet to a pod

A Service gives a group of pods one fixed name, such as `order-service`, and spreads requests over the pods that match its `selector` and are ready. If a call doesn't get through, look at `endpointslices` as in the commands above. An empty list usually means that the `selector` and the `labels` don't match, or that no pod is ready yet.

A `ClusterIP` Service can only be called from inside the cluster. To open it to the internet, put an Ingress or a Gateway at the door and split requests by domain and path. [Part 2](https://steelreed.com/en/posts/kubernetes-cho-backend-dev-phan-2/) continues from here, together with ConfigMaps and Secrets.

## When a Deployment doesn't fit

A Deployment treats all pods as the same and replaceable, which suits APIs and workers. With Kafka or a database, each pod needs its own name and disk, so use a StatefulSet. A log agent needs exactly one copy on each node, which is a DaemonSet. Something that runs once and is done, like a migration, is a Job.

You don't have to adjust `replicas` by hand forever either. The HPA recalculates it from the load with `ceil(pods × current level / target)`. CPU is measured as a percentage of `requests`, so without `requests` it has nothing to calculate with. Exercise 1 lets you try a few numbers.

## Exercises

### Exercise 1: How many pods will the HPA run

The AI configures 4 pods, a CPU request of 500m, an HPA target of 70%, `minReplicas: 2` and `maxReplicas: 20`, and writes "enough for any spike". Work out the number of pods when the average CPU per pod is 450m, 370m, and then 2000m. Is "enough for any spike" true?

::::deep[Solution to Exercise 1]
450m is 90% of the request, and `ceil(4 × 90/70)` gives 6 pods.

370m is 74%. When the difference from the target is under 10%, the HPA ignores it and keeps 4 pods.

2000m is 400%, which works out to 23 and is capped at 20. The 400% also tells you the request is far below the real load.

The claim is wrong. The HPA only notices the load after a few dozen seconds, and a JVM pod needs tens of seconds more to be ready. Keep `minReplicas` high enough for the base load and scale up before peak hours. For a worker that reads a queue, scale by the number of waiting messages (with KEDA), because its CPU tells you very little.
::::

### Exercise 2: The Service doesn't answer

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
