// Preferred: Spring's recoverer keeps key + headers and adds the error context.
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<String, String> template) {
    var recoverer = new DeadLetterPublishingRecoverer(template,
            (record, ex) -> new TopicPartition(record.topic() + ".DLT", record.partition()));
    // adds kafka_dlt-original-topic/-partition/-offset, kafka_dlt-exception-fqcn/-message/-stacktrace
    return new DefaultErrorHandler(recoverer, new FixedBackOff(0L, 0L));
}

// By hand, if you must:
private void deadLetter(ConsumerRecord<String, String> record, Exception e) throws Exception {
    ProducerRecord<String, String> dead =
            new ProducerRecord<>(DEAD_LETTER_TOPIC, null, record.key(), record.value(), record.headers());
    dead.headers().add("dlt-original-offset", Long.toString(record.offset()).getBytes(StandardCharsets.UTF_8));
    dead.headers().add("dlt-exception", String.valueOf(e.getMessage()).getBytes(StandardCharsets.UTF_8));
    kafkaTemplate.send(dead).get(10, TimeUnit.SECONDS); // fails the listener if the DLT write fails
}
