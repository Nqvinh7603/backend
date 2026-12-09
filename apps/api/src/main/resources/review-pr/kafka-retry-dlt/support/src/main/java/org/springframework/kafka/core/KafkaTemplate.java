package org.springframework.kafka.core;

import java.util.concurrent.CompletableFuture;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.springframework.kafka.support.SendResult;

/** Compile-only stub of Spring Kafka's KafkaTemplate. */
public class KafkaTemplate<K, V> {

    public CompletableFuture<SendResult<K, V>> send(ProducerRecord<K, V> record) {
        throw new UnsupportedOperationException("stub");
    }

    public CompletableFuture<SendResult<K, V>> send(String topic, K key, V data) {
        throw new UnsupportedOperationException("stub");
    }

    public CompletableFuture<SendResult<K, V>> send(String topic, V data) {
        throw new UnsupportedOperationException("stub");
    }
}
