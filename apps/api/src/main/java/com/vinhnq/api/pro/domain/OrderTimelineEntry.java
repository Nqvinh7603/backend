package com.vinhnq.api.pro.domain;

import java.time.Instant;

/**
 * One line of an order's admin timeline.
 *
 * @param kind {@code audit.<action>}, {@code funnel.<event>} or {@code mail.<kind>}
 * @param detail audit: provider ref / reason / note; funnel: the event detail; mail: its status
 */
public record OrderTimelineEntry(Instant at, String kind, String detail) {
}
