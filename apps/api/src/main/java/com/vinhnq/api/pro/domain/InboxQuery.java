package com.vinhnq.api.pro.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * The admin "Đơn hàng" table: payment orders and Pro requests in one list. Rows needing an admin (an order the member
 * says is paid, a pending request) are pinned on top, then newest first.
 *
 * @param kind ORDER, REQUEST, or null for both
 * @param status an {@link OrderStatus} or {@link RequestStatus} name, {@code ACTION} (pinned rows only), or null for any
 * @param q email substring or exact order code, or null
 * @param page 0-based page number (offset = page * size)
 * @param showNoise also list orders that need nobody (CANCELLED with reason {@code replaced}: the member switched plan
 * or voucher; EXPIRED, or PENDING past its expiry). Off by default; the EXPIRED status filter always shows them.
 * @param from rows created at or after this instant, or null
 * @param to rows created before this instant, or null (rows, counts and summary all follow the range)
 */
public record InboxQuery(String kind, String status, String q, int page, int size, boolean showNoise, Instant from,
		Instant to) {

	public static final String ACTION = "ACTION";

	private static final Set<String> STATUSES = Stream
		.concat(Arrays.stream(OrderStatus.values()).map(Enum::name), Arrays.stream(RequestStatus.values()).map(Enum::name))
		.collect(Collectors.toUnmodifiableSet());

	/** ALL (or blank) = both kinds; anything but ORDER / REQUEST is invalid. */
	public static String kind(String value) {
		if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.strip())) {
			return null;
		}
		String kind = value.strip().toUpperCase(Locale.ROOT);
		if (!kind.equals("ORDER") && !kind.equals("REQUEST")) {
			throw new InvalidInputException("kind must be ALL, ORDER or REQUEST");
		}
		return kind;
	}

	/** ALL (or blank) = any status; ACTION = rows needing an admin; else an order or request status. */
	public static String status(String value) {
		if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.strip())) {
			return null;
		}
		String status = value.strip().toUpperCase(Locale.ROOT);
		if (!status.equals(ACTION) && !STATUSES.contains(status)) {
			throw new InvalidInputException("Unknown status " + value);
		}
		return status;
	}

}
