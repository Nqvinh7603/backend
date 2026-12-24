---
title: "A Java app in a Kubernetes pod hangs or eats memory. How do you get a thread dump and a heap dump, even when the image has no shell?"
level: senior
access: max
order: 670
subtopic: k8s-ops
tags: [kubernetes, jvm, thread-dump, heap-dump, debugging]
posts: [kubernetes-cho-backend-dev, docker-cho-spring-boot]
related: [jvm-container-crashloop-oomkilled-debug, thread-dump-heap-dump-basics, heap-dump-mat-retained-heap-dominator-tree, jvm-rss-vs-xmx-kubernetes-memory]
quiz:
  question: "A Java pod restarts, `lastState` says `OOMKilled`, exit 137. `-XX:+HeapDumpOnOutOfMemoryError` is on, yet there is no dump file. Why?"
  options:
    - "`HeapDumpPath` must point at `/tmp` for the JVM to write the file"
    - "Automatic heap dumps only work when the image ships the `jcmd` tool"
    - "The kernel killed the process for exceeding the limit; no OutOfMemoryError to dump"
    - "Kubernetes wipes every file in the container as soon as it restarts"
  answer: 2
  why: "OOMKilled means the kernel cgroup killed the process when RSS passed the limit; the JVM never threw OutOfMemoryError, so the dump flag never fired. Automatic dumps only happen when the Java heap runs out first."
  wrong:
    - "`HeapDumpPath` can be any writable path; when unset, the JVM writes to its working directory."
    - "With this flag the JVM dumps by itself on `OutOfMemoryError`; it needs no `jcmd` or other JDK tool."
    - "A container's writable layer is indeed lost on restart, but here the JVM never got to create a dump file."
---

## Short answer

With a JDK in the image, `kubectl exec ... jcmd 1`; for distroless, attach an **ephemeral container** with a JDK. Write heap dumps to a **volume** and **take the pod out of traffic** first.

```mermaid
flowchart TD
  A["Pod hangs / high memory"] --> B{"Image has jcmd?"}
  B -->|"yes"| C["kubectl exec: jcmd 1"]
  B -->|"no"| D["kubectl debug --target=app<br/>JDK image"]
  C --> E["Dump to volume /dumps"]
  D --> E
  E --> F["kubectl cp locally, open in MAT"]
```

**3 points to say:**

1. A heap dump pauses the JVM: leave the Service first.
2. No tools in the image: `kubectl debug --target`.
3. Enable dump-on-OOM ahead of time, to a volume.

## 1. Getting a thread dump

Like photographing an office where everyone has frozen: take 3 shots a few seconds apart to see who is really stuck.

```bash
kubectl exec order-7f9c -- jcmd 1 Thread.print > t1.txt     # repeat 3 times, 5 seconds apart
kubectl debug -it order-7f9c --image=eclipse-temurin:25-jdk --target=app -- jcmd 1 Thread.print
```

The ephemeral container must run as the **same UID** as the app, or `jcmd` can't attach.

## 2. Getting a heap dump

- Take the pod out of traffic: `kubectl label pod order-7f9c app-`; the ReplicaSet starts a replacement and the old pod stays for inspection.
- `jcmd 1 GC.heap_dump /dumps/heap.hprof`, with `/dumps` an `emptyDir` volume.
- The file is about the size of the used heap: it counts toward `ephemeral-storage` and can get the pod evicted.

## 3. Prepare before the incident

- `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps`: an `emptyDir` survives container restarts.
- `-XX:+ExitOnOutOfMemoryError`: exit after the dump so the pod restarts clean.

## Follow-up questions

- **No `jcmd` and `kubectl debug` isn't allowed?** With a shell, `kill -3 1`: the JVM prints a thread dump to stdout, read it with `kubectl logs`.
- **OOMKilled (137) with no heap dump?** The kernel killed the process before the JVM could dump; see [OOMKilled Java pods](https://steelreed.com/en/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Trap:** "Just dump the heap on a pod that is serving traffic." The dump pauses the JVM for seconds: requests time out, and liveness may kill the pod mid-dump.
