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
 * @param after keyset position of the last row already shown, or null for the first page
 */
public record InboxQuery(String kind, String status, String q, Cursor after, int size) {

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

	/**
	 * Position in the order {@code pinned desc, createdAt desc, kind desc, id desc}. Written as
	 * {@code <pinned 0|1>:<epoch micros>:<kind>:<id>}.
	 */
	public record Cursor(boolean pinned, Instant createdAt, String kind, long id) {

		public static Cursor parse(String value) {
			if (value == null || value.isBlank()) {
				return null;
			}
			String[] parts = value.strip().split(":");
			try {
				if (parts.length != 4 || !(parts[0].equals("0") || parts[0].equals("1"))
						|| !(parts[2].equals("ORDER") || parts[2].equals("REQUEST"))) {
					throw new NumberFormatException();
				}
				long micros = Long.parseLong(parts[1]);
				Instant at = Instant.ofEpochSecond(Math.floorDiv(micros, 1_000_000L),
						Math.floorMod(micros, 1_000_000L) * 1000L);
				return new Cursor("1".equals(parts[0]), at, parts[2], Long.parseLong(parts[3]));
			}
			catch (NumberFormatException bad) {
				throw new InvalidInputException("Invalid cursor");
			}
		}

		@Override
		public String toString() {
			long micros = createdAt.getEpochSecond() * 1_000_000L + createdAt.getNano() / 1000;
			return (pinned ? "1" : "0") + ":" + micros + ":" + kind + ":" + id;
		}

	}

}
