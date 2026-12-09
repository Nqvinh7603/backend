# The event executor creates threads without any limit

`Executors.newCachedThreadPool()` starts a new thread whenever no idle one exists, with no maximum. When the analytics collector slows down to 10 s per call, 300 orders per second keep about 3,000 threads blocked at once. Each platform thread reserves its own stack, so the pod hits its memory limit or `OutOfMemoryError: unable to create native thread`, and checkout dies with it, all for best-effort analytics.

Fix: a bounded pool, for example a `ThreadPoolTaskExecutor` with 4 to 8 threads, a queue of 1,000 and a rejection policy that drops (and counts) analytics events when full. Add an HTTP timeout to the client. Measure queue size and rejected tasks.
