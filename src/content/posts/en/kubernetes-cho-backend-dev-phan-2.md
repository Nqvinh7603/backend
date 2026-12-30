---
title: "Kubernetes for backend developers part 2: ConfigMaps, Secrets, Ingress, HPA"
description: "A ConfigMap changed but the app kept the old number, 10 APIs became 10 load balancers on the bill, and the HPA added 8 pods on every deploy. Three problems from one week, and how to do configuration, incoming traffic and autoscaling properly."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [kubernetes, configmap, secret, ingress, hpa]
---

:::summary
Kubernetes doesn't restart pods when a ConfigMap changes, so treat every configuration change as a deploy. Let your HTTP APIs share one Gateway or Ingress and keep the Services behind it as `ClusterIP`. The HPA suits load that grows over a few minutes; for a jump within ten seconds, enough pods have to be there already.
:::

You change `DB_POOL_SIZE` in the ConfigMap from 10 to 20, `kubectl apply` reports success, and an hour later the pool is still 10. In the same week, the cloud bill shows 10 load balancers for 10 APIs, and the HPA adds 8 pods after each deploy although there are no more customers than usual. [Part 1](https://steelreed.com/en/posts/kubernetes-cho-backend-dev/) set up pods and Services, and this part fixes those three problems in order.

## Changing a ConfigMap doesn't restart the pods

**Environment variables are set only when a container starts, so a ConfigMap change needs new pods. Treat every configuration change as a deploy.**

A ConfigMap keeps configuration outside the image, and a Secret does the same for passwords. Both get into a pod in one of two ways:

| Way in | When the ConfigMap changes |
| --- | --- |
| Environment variable | Keeps the old value until the pod is replaced |
| File | Updates after about a minute, unless mounted with `subPath`. Spring reads it only at startup, so the pod still has to be replaced |

- Replace pods by hand: `kubectl rollout restart deploy/order-service`.
- Let a tool do it: Kustomize adds a hash of the content to the ConfigMap's name, and with Helm the hash goes in a pod annotation. The Deployment then changes with the configuration, and pods are replaced one after another.

## Mounting a Secret as files for Spring Boot

**Prefer files for passwords, because environment variables tend to get printed in error logs and debug pages.**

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

Spring Boot's `configtree` turns each file into a property, with the file name as the key.

A Secret is only base64-encoded, not encrypted, so anyone who can read the object can read the password:

- Limit who can read it with RBAC and turn on encryption for etcd.
- Don't commit the Secret file to Git.
- If you already have Vault or AWS Secrets Manager, sync from there.

## Sharing one Ingress or Gateway between many APIs

**Every Service of type `LoadBalancer` is a separately billed load balancer. Ten HTTP APIs need only one shared entry point.**

```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Spring Boot pod"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"adds, removes pods"| P
```

The entry point picks the Service by domain and path, and holds the TLS certificates. The ten Services behind it all become `ClusterIP`.

You write the routing rules with Ingress or the Gateway API. For something new choose the Gateway API, because new features are added there. Rules only work with a controller installed. Avoid ingress-nginx, which many tutorials still recommend: it stopped being maintained in March 2026.

## How the HPA calculates pods from CPU requests

**The HPA compares CPU use with `requests`, so if `requests` is too low, a small CPU rise makes it add pods you don't need.**

The formula is `ceil(pods × current level / target)`. If a pod declares no `requests`, the HPA can't calculate. Why CPU goes up on every deploy is for you to find in exercise 1.

| Where the HPA doesn't help | Why |
| --- | --- |
| The bottleneck is the database | More pods only push more connections at it |
| Scaling on JVM memory | The JVM keeps the heap it asked for, so pods hardly ever come down |
| A flash sale that shoots up in 10 seconds | The HPA needs a few dozen seconds to notice, and a Java pod about as long to start. Keep `minReplicas` high enough or add pods on a schedule |

By default the HPA waits 5 minutes before removing pods. Don't rush to shorten that, because the wait stops the number of pods from going up and down all the time.

## Exercises

### Exercise 1: The HPA adds and removes pods on every deploy

The AI configures an HPA with a CPU target of 50% and a CPU request of 200m, with the note "sensitive, so it can take the load". On every deploy the number of pods jumps from 3 to 10 and then back to 3. Why, and how do you fix it?

::::deep[Solution to Exercise 1]
A JVM that has just started uses a lot of CPU, because it is loading classes and compiling hot code. Compared with a request of 200m, that becomes several hundred percent, and the HPA works out that it needs many more pods. A few minutes later CPU drops, and the number of pods follows.

Set the request close to the CPU used when the app runs steadily, and raise the target to 60 to 70%. Keep `stabilizationWindowSeconds` for `scaleDown` at 300 seconds. Add a `startupProbe` so that a pod that isn't ready receives no requests.

If the API mostly waits for a database or other APIs, CPU doesn't tell you the load. In that case scale on requests per second per pod.
::::

## Useful phrases for interviews

- "Changing a ConfigMap doesn't trigger a rollout by itself; we hash the config into an annotation."
- "Env vars are read once at startup, mounted files update in about a minute."
- "A Secret is base64, not encryption; the protection is RBAC and etcd encryption."
- "We expose all HTTP APIs through one Gateway instead of a load balancer per service."
- "HPA CPU utilization is relative to requests, so wrong requests mean wrong scaling."
- "The HPA is too slow for a ten-second burst, so we keep a higher minReplicas before peaks."
