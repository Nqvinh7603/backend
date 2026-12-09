# Rows are marked SENT before Kafka has acknowledged them

`kafkaTemplate.send()` is asynchronous: it returns a `CompletableFuture` as soon as the record sits in the producer's memory buffer. The loop marks the row `SENT` right away and the transaction commits a moment later, before any broker has acknowledged anything. If Kafka stays unreachable longer than `delivery.timeout.ms` (2 minutes by default), the futures fail and nobody looks at them; if the pod is OOM-killed with records still buffered, they vanish. Either way the row says `SENT` and the event is gone for good; `acks: all` does not help when the result is never read.

Fix: mark a row only after its send succeeded. Collect the futures, wait for them with a timeout, mark the ones that completed, and on the first failure stop and leave the rest `PENDING` for the next run. That is at-least-once, so consumers must dedupe by `event-id`.
