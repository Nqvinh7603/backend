# The DLT record loses its key, its headers and the error, and may not arrive at all

`send(DEAD_LETTER_TOPIC, record.value())` copies only the payload. The key is gone, so a replay no longer keeps one payment's events on one partition. The original headers (trace id, event id) are gone, and nothing says where the record came from or why it failed: on-call finds a JSON blob with no topic, partition, offset or exception. The send is also fire-and-forget: if it fails, the listener has already returned, the offset is committed, and the payment has neither an invoice nor a DLT entry.

Fix: let Spring do it. `DeadLetterPublishingRecoverer` (or `@RetryableTopic`, which uses it) keeps the key, copies the headers and adds `kafka_dlt-original-topic`, `-partition`, `-offset` and `-exception-message`, and its failure fails the recovery. If you publish by hand, build a `ProducerRecord` with `record.key()` and the headers and wait for the send before returning.
