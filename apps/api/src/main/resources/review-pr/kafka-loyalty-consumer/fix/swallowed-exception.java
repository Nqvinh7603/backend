@Bean
DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<Object, Object> template) {
    // After 3 retries with backoff the record goes to order.paid.DLT; the partition moves on.
    DefaultErrorHandler handler = new DefaultErrorHandler(
            new DeadLetterPublishingRecoverer(template),
            new ExponentialBackOffWithMaxRetries(3));
    handler.addNotRetryableExceptions(DeserializationException.class);
    return handler;
}

// The listener has no try/catch: exceptions reach the container, which retries or dead-letters.
