# Blocking HTTP calls run on the JVM-wide common pool

`parallelStream()` runs on `ForkJoinPool.commonPool()`, which has cores minus 1 threads and is shared by the whole JVM. Each task here blocks 40 ms on the FX service. On a 2-vCPU pod the pool has one thread, so the export makes at most two calls at a time (that thread plus the caller), not the 8x seen on the laptop. While it runs, every other common-pool user in the service (other parallel streams, `CompletableFuture.supplyAsync` without an executor) waits behind it.

Fix: run blocking I/O on an executor sized for it, such as a fixed pool of 16 threads or virtual threads, with `CompletableFuture.supplyAsync(..., fxExecutor)` and a timeout. Better still, fetch one FX rate per currency and day: a few hundred lookups a month, not one per invoice.
