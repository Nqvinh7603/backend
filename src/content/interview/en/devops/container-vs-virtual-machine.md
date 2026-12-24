---
status: hidden
title: "How is a container different from a virtual machine?"
level: junior
access: pro
order: 310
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
  wrong:
    - "A container has no kernel of its own; its syscalls go straight to the host kernel."
    - "Containers do have namespaces hiding processes from each other. The weak point is the shared kernel underneath."
    - "A VM runs its own guest kernel; a host kernel bug must still cross the hypervisor to reach it."
---

## Short answer

A **virtual machine** runs **its own kernel** on a hypervisor. A **container** is just **a process on the host**, **sharing the kernel**, isolated by **namespaces** and limited by **cgroups**: light and fast to start, but **weaker isolation**.

```mermaid
flowchart TD
  H["Hardware"] --> HV["Hypervisor"]
  HV --> VM["VM: own kernel + app"]
  H --> K["Shared host kernel"]
  K --> C1["Container = process<br/>namespace + cgroup"]
```



**3 points to say:**

1. VMs have their own kernel; containers share the host's.
2. Namespaces isolate, cgroups limit.
3. Light and fast, but weaker isolation.

## 1. What is a container built from?

Like apartments versus houses: a VM is a house with its own foundation (kernel); a container is an apartment sharing one foundation, with its own door, but if the foundation fails the whole building suffers.

- **Namespaces**: give a process its own view of processes, network, disks; the app sees itself as PID 1.
- **Cgroups**: limit CPU and RAM; over the RAM limit the kernel kills the process (**exit code 137**).
- **Image**: read-only layers stacked up; a container adds one temporary writable layer, lost when the container is deleted.

## 2. Comparison

| | Virtual machine | Container |
|---|---|---|
| Kernel | its own | shared |
| Startup | tens of seconds – minutes | milliseconds – seconds |
| Size | GB | MB |
| Isolation | strong | weaker |

## 3. How is it used in production?

Combined: the cloud provides VMs as nodes, and Kubernetes runs many containers on each. For untrusted code, use a sandbox like **gVisor** or **Firecracker**.

## Follow-up questions

- **Why exit code 137?** 128 + 9 (SIGKILL), usually from exceeding the memory limit.
- **What to remember about the JVM in containers?** Java 10+ (and 8u191+) sizes the heap from the container limit, but only 25% by default; set `-XX:MaxRAMPercentage`.
- **How does Docker run on Mac or Windows?** Inside a hidden Linux VM, because containers need a Linux kernel.
- **Trap:** "A container is a lightweight VM." It's really an ordinary process that's been isolated.
