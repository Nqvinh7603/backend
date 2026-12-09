package com.example.shop.web;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(String code, String message, String trace) { //#stack-trace-leak

    public ApiError(String code, String message) {
        this(code, message, null);
    }
}
