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

[Part 1](https://steelreed.com/en/posts/kubernetes-cho-backend-dev/) already set up pods and Services. This part sorts out those three problems, in that order.

## The pool is still 10

A ConfigMap keeps configuration outside the image, and a Secret does the same for passwords. Both get into a pod in one of two ways: as environment variables or as files.

Environment variables are set once, when the container starts. `kubectl apply` really did change the ConfigMap, but nobody restarted the pods, so the app still holds the number 10. `kubectl rollout restart deploy/order-service` settles it.

With files, Kubernetes updates the file by itself after about a minute, unless you mount it with `subPath`, which never updates. That sounds better, but Spring reads the file once at startup and that's it. In the end the pods still have to be replaced.

So I treat every configuration change as a deploy and let a tool remember it for me. Kustomize adds a hash of the content to the ConfigMap's name; with Helm, people put that hash in an annotation on the pod. When the configuration changes, the Deployment's declaration changes with it, and the pods are replaced one after another.

## Passwords travel as files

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

A Secret is only written in base64, and anyone who can read the object can read the password. Limit who can read it with RBAC, turn on encryption for etcd, and don't commit the Secret file to Git. If you already have Vault or AWS Secrets Manager, sync from there.

## Ten load balancers on the bill

Every Service of type `LoadBalancer` asks the cloud for one of its own, and each of them costs money. Ten HTTP APIs need only one shared entrance:

```mermaid
flowchart TD
  C["Client"] --> I["Ingress / Gateway"]
  I --> S["Service"]
  S --> P["Spring Boot pod"]
  CM["ConfigMap + Secret"] --> P
  H["HPA"] -->|"adds, removes pods"| P
```

That entrance looks at the domain and the path and passes the request to the right Service. The TLS certificates live in one place too. The ten Services behind it all become `ClusterIP`.

There are two ways to write the rules for this entrance, Ingress and the Gateway API. For something new I choose the Gateway API, because that is where new features are added. Whichever you pick, the rules do nothing by themselves: you have to install a controller that reads them and carries them out. Many tutorials still tell you to install ingress-nginx, which stopped being maintained in March 2026.

## Eight extra pods after each deploy

The HPA calculates the number of pods with `ceil(pods × current level / target)`, where CPU is a percentage of `requests`. If a pod declares no `requests`, it can't calculate anything. If they are far too low, the percentage jumps whenever CPU goes up a little. Why CPU goes up on every deploy is for you to find in exercise 1.

The HPA can't cure everything either. If the bottleneck is the database, more pods only push more connections at it. Scaling on JVM memory rarely helps, because the JVM keeps the heap it has asked for and the number of pods hardly ever comes down. And for a flash sale that shoots up in 10 seconds, the HPA arrives late: it needs a few dozen seconds to notice, and a Java pod needs about as long again to start. Keep `minReplicas` high enough, or add pods on a schedule before the sale opens.

Going down is slow on purpose. By default it waits 5 minutes before removing pods. Don't rush to shorten that, because it stops the number of pods from bouncing.

## Exercises

### Exercise 1: The HPA keeps bouncing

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
