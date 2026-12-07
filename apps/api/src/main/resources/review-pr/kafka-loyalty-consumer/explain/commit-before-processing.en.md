# Offsets are committed before messages are processed

With `enable-auto-commit: true`, the Kafka client commits inside `poll()`, once a second, the offsets of every record the previous poll returned. The listener only queues the work on an executor and returns at once, so the next poll commits records still waiting in the executor's queue. When the pod is killed by a deploy or an OOM, those records are gone for good: committed but never processed. That is at-most-once.

`newFixedThreadPool` also has an unbounded queue: a lag of 2 million records becomes 2 million tasks on the heap. Eight threads working in parallel also break ordering within a partition.

Fix: process synchronously in the listener with `enable-auto-commit: false` (Spring Kafka's default; the container commits after the listener returns), and scale with more partitions and a higher `concurrency`. That gives at-least-once, so the handler must be idempotent.
