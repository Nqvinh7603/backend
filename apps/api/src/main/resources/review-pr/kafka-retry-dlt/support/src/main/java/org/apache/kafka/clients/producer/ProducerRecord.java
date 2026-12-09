package org.apache.kafka.clients.producer;

import org.apache.kafka.common.header.Header;
import org.apache.kafka.common.header.Headers;
import org.apache.kafka.common.header.internals.RecordHeaders;

/** Compile-only stub of Kafka's ProducerRecord. */
public class ProducerRecord<K, V> {

    private final String topic;
    private final Integer partition;
    private final K key;
    private final V value;
    private final Headers headers;

    public ProducerRecord(String topic, Integer partition, K key, V value, Iterable<Header> headers) {
        this.topic = topic;
        this.partition = partition;
        this.key = key;
        this.value = value;
        this.headers = new RecordHeaders(headers);
    }

    public ProducerRecord(String topic, K key, V value) {
        this(topic, null, key, value, null);
    }

    public ProducerRecord(String topic, V value) {
        this(topic, null, null, value, null);
    }

    public String topic() {
        return topic;
    }

    public Integer partition() {
        return partition;
    }

    public K key() {
        return key;
    }

    public V value() {
        return value;
    }

    public Headers headers() {
        return headers;
    }
}
