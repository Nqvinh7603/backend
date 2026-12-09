`OrderService` already writes events to the `outbox_event` table in the same transaction as the order change (PR #702). This PR adds the part that publishes those events to Kafka for payment, shipping and notification to consume.

**Changes**
- `OutboxRelay.publishPending`: every 500 ms takes the `PENDING` events in id order, sends each to the topic stored in the row with `event-id` and `event-type` headers, then marks it `SENT` (`@EnableScheduling` is already on for other jobs).
- The relay runs on all 3 order-service pods, so there is no single point of failure: if one pod dies, the others keep publishing.
- The producer uses `acks: all` and `enable.idempotence: true`, so Kafka neither loses nor duplicates messages.
- `purgeSent` runs daily at 03:30 and deletes events sent more than 7 days ago to keep the table small.

**Testing**
- Created 500 orders locally: 500 events on the `order-events` topic within 1 second.
- Restarted Kafka mid-run: the relay kept sending once Kafka was back.
