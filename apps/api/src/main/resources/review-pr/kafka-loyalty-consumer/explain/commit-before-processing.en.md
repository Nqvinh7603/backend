# Offsets are committed before messages are processed

With `enable-auto-commit: true`, the Kafka client commits inside `poll()`, once a second, the offsets of every record the previous poll returned. The listener only queues the work on an executor and returns at once, so the next poll commits records still waiting in the executor's queue. When the pod is killed by a deploy or an OOM, those records are gone for good: committed but never processed. That is at-most-once.

`newFixedThreadPool(8)` also has an unbounded queue: a lag of 2 million records becomes 2 million tasks on the heap. Eight threads running in parallel break ordering within a partition, and two events for the same customer can award points at the same time. On top of that, `auto-offset-reset: earliest` makes a new group (or one whose offsets expired) replay everything still in the topic's retention.

Fix: process synchronously in the listener with `enable-auto-commit: false` (Spring Kafka's default; the container commits after the listener returns), and scale with more partitions and a higher `concurrency`. After the fix this setup delivers at least once: a record can be processed again, so the handler must be idempotent.
