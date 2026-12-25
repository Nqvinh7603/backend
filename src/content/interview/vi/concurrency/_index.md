---
title: "Concurrency"
description: "Thread, race condition, synchronized, volatile, deadlock, thread pool, virtual thread và CompletableFuture."
order: 40
concise: true
subtopics:
  - id: thread-basics
    title: "Thread cơ bản"
    description: "Process và thread, vòng đời thread, xử lý interrupt."
  - id: shared-state
    title: "Khoá và dữ liệu dùng chung"
    description: "Race condition, synchronized, volatile, CAS, lock, deadlock và false sharing."
  - id: thread-pools
    title: "Thread pool và đồng bộ hoá"
    description: "Executor, latch/semaphore, chọn kích thước pool, exception ở thread khác, ThreadLocal."
  - id: async-virtual-threads
    title: "Bất đồng bộ và virtual thread"
    description: "CompletableFuture, @Async, gọi song song có timeout, virtual thread."
  - id: java-25-concurrency
    tier: extended
    title: "Concurrency Java 21–25"
    description: "ScopedValue, pinning của virtual thread và structured concurrency."
---
