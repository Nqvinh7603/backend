// OutboxRepository: a bounded batch per run.
List<OutboxEvent> findTop500ByStatusOrderByIdAsc(OutboxStatus status);

// OutboxRelay: drain a backlog batch by batch, one short transaction each.
@Scheduled(fixedDelay = 500)
public void publishPending() {
    int sent;
    do {
        sent = transactionTemplate.execute(status -> publishBatch()); // returns rows marked SENT
    } while (sent == 500);
}

// Migration: keep the poll cheap while SENT rows pile up for 7 days.
// CREATE INDEX outbox_event_pending_idx ON outbox_event (id) WHERE status = 'PENDING';
