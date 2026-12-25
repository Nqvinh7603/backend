---
title: "JVM"
description: "JVM memory areas, class loading, the G1/ZGC garbage collectors, diagnosing OOM, virtual memory and I/O models."
order: 50
concise: true
subtopics:
  - id: jvm-internals
    title: "Memory, class loading, GC and JIT"
    description: "Memory areas, class loading, how GC finds garbage, JIT, G1 vs ZGC, object headers and the AOT cache."
  - id: os-under-jvm
    tier: extended
    title: "The OS under the JVM"
    description: "Virtual memory, file descriptors and I/O models."
  - id: production-troubleshooting
    title: "Troubleshooting the JVM in production"
    description: "Reading heap dumps in MAT, OutOfMemoryError, RSS on Kubernetes, 100% CPU and Tomcat limits."
---
