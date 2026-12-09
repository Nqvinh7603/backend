// One active relay across all pods (ShedLock + a shedlock table); keeps the global order.
@Scheduled(fixedDelay = 500)
@SchedulerLock(name = "outbox-relay", lockAtMostFor = "PT30S", lockAtLeastFor = "PT0.2S")
@Transactional
public void publishPending() {
    List<OutboxEvent> batch = outboxRepository.findTop500ByStatusOrderByIdAsc(OutboxStatus.PENDING);
    ...
}

// Needs more throughput? Let each pod claim its own rows instead:
// @Query(value = """
//     select * from outbox_event where status = 'PENDING'
//     order by id limit 500 for update skip locked""", nativeQuery = true)
// List<OutboxEvent> claimBatch();
// Two pods may then send events of the same order concurrently; to keep per-order
// ordering, assign aggregates to pods (e.g. where hashtext(aggregate_id) % :pods = :me).
