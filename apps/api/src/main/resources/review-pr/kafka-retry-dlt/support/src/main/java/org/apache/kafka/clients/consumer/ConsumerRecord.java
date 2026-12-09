package org.apache.kafka.clients.consumer;

import org.apache.kafka.common.header.Headers;
import org.apache.kafka.common.header.internals.RecordHeaders;

/** Compile-only stub of Kafka's ConsumerRecord. */
public class ConsumerRecord<K, V> {

    private final String topic;
    private final int partition;
    private final long offset;
    private final K key;
    private final V value;
    private final Headers headers = new RecordHeaders();

    public ConsumerRecord(String topic, int partition, long offset, K key, V value) {
        this.topic = topic;
        this.partition = partition;
        this.offset = offset;
        this.key = key;
        this.value = value;
    }

    public String topic() {
        return topic;
    }

    public int partition() {
        return partition;
    }

    public long offset() {
        return offset;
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
