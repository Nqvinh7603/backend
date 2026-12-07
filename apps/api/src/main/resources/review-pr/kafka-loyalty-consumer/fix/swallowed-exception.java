@Bean
DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<Object, Object> template) {
    // 3 retries waiting 1 s, 2 s, 4 s (capped at 10 s), then the record goes to order.paid.DLT
    // and the partition moves on.
    ExponentialBackOffWithMaxRetries backOff = new ExponentialBackOffWithMaxRetries(3);
    backOff.setInitialInterval(1_000);
    backOff.setMultiplier(2.0);
    backOff.setMaxInterval(10_000);
    DefaultErrorHandler handler = new DefaultErrorHandler(new DeadLetterPublishingRecoverer(template), backOff);
    // Broken JSON will never parse: skip the retries, dead-letter it at once.
    handler.addNotRetryableExceptions(JsonProcessingException.class);
    return handler;
}

// The listener has no try/catch: exceptions reach the container, which retries or dead-letters.
