# Sleeping inside the listener blocks the poll loop and triggers rebalances

The listener runs on the consumer thread, and `poll()` is not called again until it returns. One failing record sleeps 1 + 2 + 4 + 8 + 16 = 31 s, plus six API timeouts. When the e-invoice API is down, every record fails the same way: about ten records later the consumer has not polled for 5 minutes (`max.poll.interval.ms`), is kicked out of the group and its partitions move to another pod. That pod re-reads from the last committed offset, hits the same outage, sleeps and is kicked out too. The group spends the outage rebalancing and every partition stalls.

Fix: do not wait on the consumer thread. Use non-blocking retries (`@RetryableTopic` with a 1 s exponential backoff): a failed record goes to a delay topic and the main partition keeps flowing. Blocking retries via `DefaultErrorHandler` are fine only if their total stays far below `max.poll.interval.ms`.
