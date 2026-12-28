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

A virtual machine runs its own kernel. A container is a process on the host that shares the host's kernel, so it is light and starts fast but is less isolated.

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
3. A host kernel bug affects every container.

## 1. A container is a process with namespaces and cgroups

On a Linux host, `ps aux` lists the `java -jar app.jar` process next to everything else on the box. Run it inside the container and the app is PID 1, almost alone. Namespaces create that private view, for processes, network and disks.

Cgroups handle the limits: over the CPU limit the process is throttled, over the RAM limit the kernel kills it.

The app's files come from the image, a stack of read-only layers. The container adds a writable layer that is deleted with it, so anything you need to keep goes in a volume.

## 2. A VM is heavier because it boots a whole OS

A VM usually needs tens of seconds to a few minutes before it is ready, and its disk is measured in GB. A container only starts another process, usually in under a second, not counting JVM startup.

The price is isolation: an attacker who exploits the host kernel reaches every container on the machine. A VM has its own kernel, so they still have to get past the hypervisor.

## 3. Production runs containers on VMs

The cloud provides VMs as nodes, and Kubernetes runs many containers on each node. To run code sent in by strangers, use gVisor (it intercepts syscalls before they reach the host kernel) or Firecracker (a tiny VM per workload).

## Follow-up questions

- **Why exit code 137?** 128 + 9 (SIGKILL), usually from exceeding the memory limit.
- **What to remember about the JVM in containers?** Java 10+ (and 8u191+) sizes the heap from the container limit, only 25% by default; adjust it with `-XX:MaxRAMPercentage`.
- **How does Docker run on Mac or Windows?** Inside a hidden Linux VM, because Linux containers need a Linux kernel.
- **Trap:** Call a container a "lightweight VM" and expect a follow-up: there is no kernel inside a container.
