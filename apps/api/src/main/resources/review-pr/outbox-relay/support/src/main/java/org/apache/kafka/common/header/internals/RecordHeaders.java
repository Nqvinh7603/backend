package org.apache.kafka.common.header.internals;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import org.apache.kafka.common.header.Header;
import org.apache.kafka.common.header.Headers;

/** Compile-only stub of Kafka's RecordHeaders. */
public class RecordHeaders implements Headers {

    private final List<Header> headers = new ArrayList<>();

    public RecordHeaders() {
    }

    public RecordHeaders(Iterable<Header> headers) {
        if (headers != null) {
            headers.forEach(this.headers::add);
        }
    }

    @Override
    public Headers add(String key, byte[] value) {
        headers.add(new Header() {
            @Override
            public String key() {
                return key;
            }

            @Override
            public byte[] value() {
                return value;
            }
        });
        return this;
    }

    @Override
    public Header lastHeader(String key) {
        for (int i = headers.size() - 1; i >= 0; i--) {
            if (headers.get(i).key().equals(key)) {
                return headers.get(i);
            }
        }
        return null;
    }

    @Override
    public Iterator<Header> iterator() {
        return headers.iterator();
    }
}
