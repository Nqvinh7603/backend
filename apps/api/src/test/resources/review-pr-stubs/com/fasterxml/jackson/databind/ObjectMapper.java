package com.fasterxml.jackson.databind;

import com.fasterxml.jackson.core.JsonProcessingException;

/** Compile-only stub of Jackson 2's ObjectMapper. */
public class ObjectMapper {

    public <T> T readValue(String content, Class<T> type) throws JsonProcessingException {
        throw new UnsupportedOperationException("stub");
    }

    public String writeValueAsString(Object value) throws JsonProcessingException {
        throw new UnsupportedOperationException("stub");
    }
}
