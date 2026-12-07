# Every error is swallowed, so the message counts as done

`catch (Exception e)` plus `log.warn` turns every failure into "processed": if the DB is down for 30 seconds, every event in those 30 seconds is dropped, customers lose points, with no retry, no DLQ and no alert, only a warn line without a stack trace. Transient failures (timeouts, deadlocks) and permanent ones (broken JSON) are handled the same way.

Even without the `catch`, an exception thrown inside an `executor.submit` task only lands in a `Future` nobody reads. To get retries, the exception has to reach the listener container.

Fix: let exceptions escape the listener (now synchronous). Configure a `DefaultErrorHandler` with backoff (say 3 attempts, 1–10 seconds) and a `DeadLetterPublishingRecoverer` that publishes to `order.paid.DLT`; mark non-retryable failures (deserialization) through `ErrorHandlingDeserializer`. Count messages sent to the DLT and alert on them.
