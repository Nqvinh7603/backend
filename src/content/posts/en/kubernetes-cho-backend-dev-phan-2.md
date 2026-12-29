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

You change `DB_POOL_SIZE` in the ConfigMap from 10 to 20. `kubectl apply` reports success. An hour later the pool is still 10. In the same week, the cloud bill shows 10 load balancers for 10 APIs, and the HPA adds 8 pods after each deploy although there are no more customers than usual.

[Part 1](https://steelreed.com/en/posts/kubernetes-cho-backend-dev/) already set up pods and Services. This part explains the cause and the fix for each of those three problems, in that order.

## Changing a ConfigMap doesn't restart the pods

A ConfigMap keeps configuration outside the image, and a Secret does the same for passwords. Both get into a pod in one of two ways: as environment variables or as files.

Environment variables are set once, when the container starts. `kubectl apply` really did change the ConfigMap, but nobody restarted the pods, so the app still uses the value 10. Run `kubectl rollout restart deploy/order-service` and the new pods get 20.

With files, Kubernetes updates the file by itself after about a minute, unless you mount it with `subPath`, which never updates. That sounds more convenient, but Spring reads the file only once, at startup, so the pods still have to be replaced.

So I treat every configuration change as a deploy and let a tool trigger the pod replacement. Kustomize adds a hash of the content to the ConfigMap's name; with Helm, people put that hash in an annotation on the pod. When the configuration changes, the Deployment's declaration changes with it, and the pods are replaced one after another.

## Mounting a Secret as files for Spring Boot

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

Spring Boot's `configtree` turns each file into a property, with the file name as the key. I prefer files for passwords, because environment variables tend to get printed in error logs and debug pages.

A Secret is only base64-encoded, which is not encryption, so anyone who can read the object can read the password. Limit who can read it with RBAC, turn on encryption for etcd, and don't commit the Secret file to Git. If you already have Vault or AWS Secrets Manager, sync from there.

## Sharing one Ingress or Gateway between many APIs

Every Service of type `LoadBalancer` asks the cloud for its own load balancer, and each of them costs money. Ten HTTP APIs need only one shared entry point:

```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Spring Boot pod"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"adds, removes pods"| P
```

That entry point looks at the domain and the path and passes the request to the right Service. The TLS certificates live in one place too. The ten Services behind it all become `ClusterIP`.

There are two ways to write the routing rules for this entry point, Ingress and the Gateway API. For something new I choose the Gateway API, because that is where new features are added. Whichever you pick, the rules do nothing by themselves: you have to install a controller that reads them and carries them out. Many tutorials still tell you to install ingress-nginx, which stopped being maintained in March 2026.

## How the HPA calculates pods from CPU requests

The HPA calculates the number of pods with `ceil(pods × current level / target)`, where CPU is a percentage of `requests`. If a pod declares no `requests`, it can't calculate anything. If they are far too low, the percentage jumps whenever CPU goes up a little, and the HPA adds pods you don't need. Why CPU goes up on every deploy is for you to find in exercise 1.

The HPA doesn't solve every case. If the bottleneck is the database, more pods only push more connections at it. Scaling on JVM memory rarely helps, because the JVM keeps the heap it has asked for and the number of pods hardly ever comes down. And for a flash sale that shoots up in 10 seconds, the HPA arrives late: it needs a few dozen seconds to notice, and a Java pod needs about as long again to start. Keep `minReplicas` high enough, or add pods on a schedule before the sale opens.

The HPA removes pods slowly on purpose. By default it waits 5 minutes first. Don't rush to shorten that, because the wait stops the number of pods from going up and down all the time.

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
