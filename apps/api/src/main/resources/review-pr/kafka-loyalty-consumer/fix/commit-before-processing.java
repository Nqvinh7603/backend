@KafkaListener(topics = "order.paid", groupId = "loyalty-service", concurrency = "3")
public void onOrderPaid(OrderPaidEvent event) {
    // Synchronous: the container commits the offset only after this method returns.
    loyaltyService.addPoints(event.eventId(), event.customerId(), event.amount());
}

// application.yml
// spring.kafka.consumer.enable-auto-commit: false   (Spring Kafka's default)
// spring.kafka.listener.ack-mode: record            (or batch, the default: commit after processing)
