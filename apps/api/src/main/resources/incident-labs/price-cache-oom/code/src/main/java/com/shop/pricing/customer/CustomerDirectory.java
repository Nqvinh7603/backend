package com.shop.pricing.customer;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lab runtime: stand-in for the in-memory copy of customer-profile-service segments (kept in sync from the Kafka topic
 * customer.segments.v1; the sandbox has no Kafka). {@link #segmentOf} is an O(1) lookup, no remote call.
 * In the lab, customers that were not assigned explicitly get a fixed pseudo-random segment with the production mix.
 * Read-only.
 */
public class CustomerDirectory {

	private final Map<String, Segment> assigned = new ConcurrentHashMap<>();

	/** Applies a customer.segments.v1 event. */
	public void assign(String customerId, Segment segment) {
		assigned.put(customerId, segment);
	}

	/** The customer's promo segment; anonymous visitors (null) are STANDARD. */
	public Segment segmentOf(String customerId) {
		if (customerId == null) {
			return Segment.STANDARD;
		}
		Segment segment = assigned.get(customerId);
		if (segment != null) {
			return segment;
		}
		int bucket = Math.floorMod(customerId.hashCode() * 0x9E3779B1, 100);
		return bucket < 70 ? Segment.STANDARD : bucket < 88 ? Segment.SILVER : bucket < 98 ? Segment.GOLD : Segment.STAFF;
	}

}
