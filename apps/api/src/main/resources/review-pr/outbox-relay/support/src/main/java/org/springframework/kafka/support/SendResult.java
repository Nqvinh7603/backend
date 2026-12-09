package org.springframework.kafka.support;

import org.apache.kafka.clients.producer.ProducerRecord;

/** Compile-only stub of Spring Kafka's SendResult. */
public class SendResult<K, V> {

    private final ProducerRecord<K, V> producerRecord;

    public SendResult(ProducerRecord<K, V> producerRecord) {
        this.producerRecord = producerRecord;
    }

    public ProducerRecord<K, V> getProducerRecord() {
        return producerRecord;
    }
}
