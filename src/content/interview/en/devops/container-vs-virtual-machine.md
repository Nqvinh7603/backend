---
title: "How is a container different from a virtual machine?"
level: junior
access: free
order: 210
subtopic: docker
tags: [docker, container]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, jvm-container-crashloop-oomkilled-debug]
---

## Short answer

A **virtual machine** emulates hardware and runs **its own kernel** on a hypervisor; a **container** is just **a process on the host**, **sharing the kernel**, isolated with **namespaces** and resource-limited with **cgroups**. So containers start in a few hundred milliseconds with images of tens to hundreds of MB, but **isolation is weaker** than a VM's.

## 1. What mechanisms make a container?

- **Namespaces**: give the process its own view of PIDs, network, mounts, UTS, users; inside the container the app sees itself as **PID 1**.
- **Cgroups**: limit CPU, memory, I/O; exceed the memory limit and the kernel's **OOM killer** kills the process (**exit code 137**).
- **Images**: stacked read-only layers (union filesystem); the container adds **one temporary writable layer** on top, lost when the container is removed.

## 2. Comparison

| | Virtual machine | Container |
|---|---|---|
| Kernel | Its own | Shared with host |
| Startup | Tens of seconds – minutes | Milliseconds – seconds |
| Size | GB | MB |
| Isolation | Strong (hypervisor boundary) | Weaker (a kernel bug affects every container) |
| Density | Low | High |

## 3. How is production usually set up?

- **Combined**: the cloud provides VMs as nodes, Kubernetes runs many containers per VM.
- For strong isolation of untrusted code (multi-tenant): sandboxes such as **gVisor, Kata Containers, Firecracker microVMs**.

## 4. What matters when running a JVM in a container?

- The JVM must be **cgroup-aware**: since Java 10, `UseContainerSupport` is on by default and heap sizing uses **the container's limit**, not host RAM.
- **PID 1 must receive signals**: when launched through a shell, SIGTERM may never reach the JVM.

## Summary

- VM: own kernel, strong isolation, heavy.
- Container: a process sharing the kernel, namespaces + cgroups, light.
- Exceeding the memory limit → OOM kill, exit 137.
- In practice: containers on VMs; sandboxes when you need more.

## Follow-up questions

- **How do Linux containers run on a Mac?** Docker Desktop runs a small Linux VM underneath.
- **Why exit code 137?** 128 + 9 (SIGKILL), from the OOM killer or a forced kill.
- **Why use Docker?** It packages the app with its runtime and libraries into **one versioned image**: it runs the same on a dev machine, in CI and in production (no more "works on my machine"), starts fast, and is easy to replicate when scaling.
- **Trap:** "A container is a lightweight VM." It's actually an ordinary, isolated process.

::::deep[Why launching through a shell loses SIGTERM]
`ENTRYPOINT java -jar app.jar` (shell form) runs `/bin/sh -c "java …"`: the shell is PID 1, the JVM is a child, and many shells don't forward SIGTERM. Kubernetes sends SIGTERM, the JVM never gets it, and after the grace period it's SIGKILLed: no graceful shutdown. Use the exec form `ENTRYPOINT ["java","-jar","app.jar"]`, `exec java …` in a script, or a tiny init like `tini`.
::::

::::deep[The minimal flow: Dockerfile → image → container]
```dockerfile
FROM eclipse-temurin:25-jre
COPY target/app.jar /app/app.jar
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

```bash
docker build -t shop/order:1.4.0 .          # build the image
docker run -d -p 8080:8080 shop/order:1.4.0  # run a container from it
```

The official `openjdk` image has been **deprecated** since 2022; use a maintained distribution such as **Eclipse Temurin**, Amazon Corretto or a distroless image. This shows the idea; a production Dockerfile also needs a multi-stage build, a non-root user and a separate layer for dependencies.
::::
