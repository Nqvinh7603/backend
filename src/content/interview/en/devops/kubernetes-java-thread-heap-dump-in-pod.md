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

If the image has a JDK, run `jcmd 1` through `kubectl exec`. For distroless, `kubectl debug` attaches an extra container that has one. Write heap dumps to a volume, after taking the pod out of traffic.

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

1. A heap dump pauses the JVM: pull the pod first.
2. No tools in the image: `kubectl debug --target`.
3. Enable dump-on-OOM ahead of time, to a volume.

## 1. Taking three thread dumps when requests hang

When requests hang and CPU is low, threads are usually waiting on a lock or on the DB. One dump can't tell you. Take three, 5 seconds apart, and the request threads sitting on the same line of code in all three are the stuck ones.

```bash
kubectl exec order-7f9c -- jcmd 1 Thread.print > t1.txt     # repeat 3 times, 5 seconds apart
kubectl debug -it order-7f9c --image=eclipse-temurin:25-jdk --target=app -- jcmd 1 Thread.print
```

The second command is for images with no shell. The attached container must run as the same UID as the app, or `jcmd` can't attach.

## 2. Removing the pod from the Service before a heap dump

`kubectl label pod order-7f9c app-` makes the Service stop sending requests to the pod. The ReplicaSet starts a replacement and the old pod stays for you to inspect. Only then run `jcmd 1 GC.heap_dump /dumps/heap.hprof`, with `/dumps` an `emptyDir` volume.

The file is about the size of the used heap and counts toward `ephemeral-storage`; go over the limit and the pod is evicted, file included. `kubectl cp` needs `tar` in the container, which distroless lacks, so copy from the debug container through `/proc/1/root/dumps`.

## 3. JVM flags for a heap dump on `OutOfMemoryError`

- `-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps` dumps by itself when the heap runs out. An `emptyDir` survives container restarts.
- `-XX:+ExitOnOutOfMemoryError` makes the JVM exit after the dump, so the container restarts clean.

## Follow-up questions

- **No `jcmd` and `kubectl debug` isn't allowed?** With a shell, `kill -3 1`: the JVM prints a thread dump to stdout, read it with `kubectl logs`.
- **OOMKilled (137) with no heap dump?** The kernel killed the process before the JVM could dump; see [OOMKilled Java pods](https://steelreed.com/en/interview/devops/jvm-container-crashloop-oomkilled-debug/).
- **Trap:** Dumping the heap on a pod that is serving traffic pauses the JVM for seconds. Requests time out, and liveness may kill the pod with the file half written.
