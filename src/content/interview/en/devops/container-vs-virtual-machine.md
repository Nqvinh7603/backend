---
title: "How is a container different from a virtual machine?"
level: junior
access: free
order: 40
tags: [docker, container]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, jvm-container-crashloop-oomkilled-debug]
---

## Short answer

A VM emulates hardware and runs its own OS kernel on a hypervisor; a container is just a process on the host sharing its kernel, isolated with namespaces and resource-limited with cgroups. That is why containers start in hundreds of milliseconds and images are tens to hundreds of MB, but the isolation is weaker than a VM's.

## Deep dive

### Mechanics

- **Namespaces** give the process its own view: PID, network, mount, UTS, user. Inside a container the app sees itself as PID 1.
- **Cgroups** cap CPU, memory and I/O. Exceed the memory limit and the kernel OOM killer kills the process (exit code 137).
- **Images** are stacked read-only layers (union filesystem); the container adds a thin writable layer on top, which disappears when the container is removed.

### Comparison

| | Virtual machine | Container |
|---|---|---|
| Kernel | Own | Shared with host |
| Startup | Tens of seconds to minutes | Milliseconds to seconds |
| Size | GBs | MBs |
| Isolation | Strong (hypervisor boundary) | Weaker (a kernel bug affects all containers) |
| Density | Low | High |

### In production

The two are usually combined: the cloud gives you VMs as nodes and Kubernetes runs many containers on each. When you need strong isolation for untrusted code (multi-tenant), use sandboxes such as gVisor, Kata Containers or Firecracker microVMs.

## Tips & follow-ups

- Follow-up: "How do Linux containers run on a Mac?" — Docker Desktop runs a small Linux VM underneath.
- Strong signal: mention the JVM must be cgroup-aware (Java 10+ enables `UseContainerSupport` by default) so heap sizing follows the container limit, not host RAM.
- Note that PID 1 must handle signals: when launched through a shell, SIGTERM may never reach the JVM.
- **Common misconception:** a container is a "lightweight VM"; it is an ordinary process with isolation.
