# Every error is swallowed, so the message counts as done

`catch (Exception e)` plus `log.warn` turns every failure into "processed": if the DB is down for 30 seconds, every event in those 30 seconds is dropped, customers lose points, with no retry, no DLQ and no alert, only a warn line without a stack trace. Transient failures (timeouts, deadlocks) and permanent ones (broken JSON) are handled the same way.

Even without the `catch`, an exception thrown inside an `executor.submit` task only lands in a `Future` nobody reads. To get retries, the exception has to reach the listener container.

Fix: let exceptions escape the listener (now synchronous). Configure a `DefaultErrorHandler` with backoff (3 retries waiting 1, 2, 4 seconds, capped at 10) and a `DeadLetterPublishingRecoverer` that publishes to `order.paid.DLT`; mark failures that can never succeed (broken JSON) as not retryable so they go to the DLT at once. Count messages sent to the DLT and alert on them.
