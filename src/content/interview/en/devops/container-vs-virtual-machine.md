---
title: "How is a container different from a virtual machine?"
level: junior
access: free
order: 210
subtopic: docker
tags: [docker, container]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, jvm-container-crashloop-oomkilled-debug]
quiz:
  question: "A vulnerability in the host's Linux kernel is exploited. Why is this more dangerous for containers than for virtual machines?"
  options:
    - "Containers run their own kernel, but it is older than the VM's"
    - "All containers share the host kernel; a VM has its own kernel"
    - "Containers have no namespaces, so all processes see each other"
    - "VMs do not run on any kernel, so they are not affected"
  answer: 1
  why: "A container is just a process on the host, isolated with namespaces and cgroups, so a kernel bug affects every container. A VM runs its own kernel on a hypervisor, so isolation is stronger."
---

## Short answer

A **virtual machine** runs its **own kernel** on a hypervisor; a **container** is just a **process on the host**, **sharing the kernel**, isolated with **namespaces** and limited with **cgroups**. Much lighter and faster to start, but **weaker isolation**.

```mermaid
flowchart TD
  H["Hardware"] --> HV["Hypervisor"]
  HV --> VM["VM: own kernel + app"]
  H --> K["Shared host kernel"]
  K --> C1["Container = process<br/>namespace + cgroup"]
```

**3 points to say:**

1. **VM**: own kernel, strong isolation, heavy (GB, tens of seconds to boot); **container**: MB, starts in milliseconds to seconds.
2. A kernel vulnerability affects **every container** on the host; in practice containers run **on VMs**, and stronger isolation uses a sandbox.
3. A JVM over the cgroup **memory limit** gets **OOM killed, exit 137** (128 + SIGKILL).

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
