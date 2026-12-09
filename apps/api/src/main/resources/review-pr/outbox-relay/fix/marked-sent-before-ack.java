// Send the batch, then mark only what Kafka acknowledged.
List<CompletableFuture<SendResult<String, String>>> futures = new ArrayList<>(batch.size());
for (OutboxEvent event : batch) {
    futures.add(kafkaTemplate.send(toRecord(event)));
}
for (int i = 0; i < batch.size(); i++) {
    try {
        futures.get(i).get(10, TimeUnit.SECONDS);   // broker ack (acks=all)
    } catch (ExecutionException | TimeoutException e) {
        log.warn("Outbox event {} not acknowledged, retrying next run", batch.get(i).getEventId(), e);
        break;                                       // the rest stays PENDING, in order
    } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        break;
    }
    batch.get(i).markSent(clock.instant());
}
// At-least-once: a row acknowledged but not yet committed is sent again,
// so consumers dedupe by the event-id header.
