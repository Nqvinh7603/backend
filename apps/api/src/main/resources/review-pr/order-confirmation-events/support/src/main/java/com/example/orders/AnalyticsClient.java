package com.example.orders;

import java.util.Map;

/** Blocking HTTP client for the analytics collector. */
public interface AnalyticsClient {

    void track(String event, Map<String, Object> properties);
}
