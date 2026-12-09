package org.apache.kafka.common.header;

/** Compile-only stub of Kafka's Headers. */
public interface Headers extends Iterable<Header> {

    Headers add(String key, byte[] value);

    Header lastHeader(String key);
}
