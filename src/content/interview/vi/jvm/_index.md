---
title: "JVM"
description: "Vùng nhớ của JVM, classloader, garbage collector G1/ZGC, chẩn đoán OOM, bộ nhớ ảo và mô hình I/O."
order: 50
concise: true
subtopics:
  - id: jvm-internals
    title: "Bộ nhớ, class loading, GC và JIT"
    description: "Các vùng nhớ, nạp class, GC tìm rác thế nào, JIT, G1 và ZGC, header object và AOT cache."
  - id: os-under-jvm
    tier: extended
    title: "Hệ điều hành bên dưới JVM"
    description: "Bộ nhớ ảo, file descriptor và mô hình I/O."
  - id: production-troubleshooting
    title: "Gỡ sự cố JVM trên production"
    description: "Đọc heap dump bằng MAT, OutOfMemoryError, RSS trên Kubernetes, CPU 100% và giới hạn của Tomcat."
---
