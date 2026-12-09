// Key = aggregate id: every event of one order goes to the same partition, in send order.
private ProducerRecord<String, String> toRecord(OutboxEvent event) {
    ProducerRecord<String, String> record =
            new ProducerRecord<>(event.getTopic(), event.getAggregateId(), event.getPayload());
    record.headers().add("event-id", event.getEventId().toString().getBytes(StandardCharsets.UTF_8));
    record.headers().add("event-type", event.getType().getBytes(StandardCharsets.UTF_8));
    return record;
}
// enable.idempotence=true (already set) keeps producer retries from reordering a partition.
