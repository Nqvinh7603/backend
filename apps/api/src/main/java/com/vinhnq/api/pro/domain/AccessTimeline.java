package com.vinhnq.api.pro.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * One member's paid access as of {@code now}, read from their live entitlement rows (PRO and MAX periods).
 *
 * <p>
 * Rules (owner decision 09/12/2026, "paid or gifted Pro time is never lost"):
 * <ul>
 * <li>The current tier is the highest tier with an active row.</li>
 * <li>Max runs on top of Pro. Granting Max for a duration D from instant A freezes Pro: {@link #freeze} moves every
 * time-limited Pro row's time after A by D, so it resumes when Max ends. Lifetime Pro (no end) needs no move.</li>
 * <li>That holds for Pro of every kind: paid, the Pro of a combo, gifted, granted by an admin, bonus months (owner
 * decision 22/12/2026; it replaces the 12/12 rule that turned paid Pro into a discount on Max). No Pro value is ever
 * taken off a Max price.</li>
 * <li>Max bought while Max is active starts where the current Max ends ({@link #maxStart}).</li>
 * <li>Pro bought while Max is active queues after Max and after any frozen Pro ({@link #proStart}).</li>
 * </ul>
 *
 * @param maxUntil end of the current Max period (null = no Max now)
 * @param accessUntil end of the uninterrupted paid period (Max then Pro) containing now; null = none or no end (see
 * {@code active} and {@code lifetime})
 * @param proAfterMax Pro continues when Max ends (frozen or queued Pro, or lifetime Pro)
 * @param proAfterMaxUntil end of that Pro (null = lifetime, or none)
 */
public record AccessTimeline(Instant now, boolean active, boolean lifetime, Instant accessUntil, boolean max,
		Instant maxUntil, boolean proAfterMax, Instant proAfterMaxUntil) {

	public static AccessTimeline of(List<Entitlement> live, Instant now) {
		boolean active = live.stream().anyMatch(e -> e.isActive(now));
		Instant accessEnd = active ? chainEnd(live, now) : null;
		List<Entitlement> maxRows = live.stream().filter(Entitlement::isMax).toList();
		boolean max = maxRows.stream().anyMatch(e -> e.isActive(now));
		Instant maxEnd = max ? chainEnd(maxRows, now) : null;
		boolean proAfter = false;
		Instant proAfterEnd = null;
		if (max && maxEnd != null) {
			List<Entitlement> proRows = live.stream().filter(e -> !e.isMax()).toList();
			proAfter = proRows.stream().anyMatch(e -> covers(e, maxEnd));
			proAfterEnd = proAfter ? chainEnd(proRows, maxEnd) : null;
		}
		return new AccessTimeline(now, active, active && accessEnd == null, accessEnd, max, maxEnd, proAfter,
				proAfterEnd);
	}

	/** Pro kept for after Max has no end (lifetime Pro). */
	public boolean proAfterMaxLifetime() {
		return proAfterMax && proAfterMaxUntil == null;
	}

	/** Whole days of Pro kept for after Max (rounded to the nearest day); 0 when none or lifetime. */
	public long frozenProDays() {
		if (!proAfterMax || proAfterMaxUntil == null) {
			return 0;
		}
		return days(Duration.between(maxUntil, proAfterMaxUntil));
	}

	/** Has Pro with no end (Max on top or not). */
	public boolean proLifetime() {
		return lifetime || proAfterMaxLifetime();
	}

	static long days(Duration d) {
		return (d.toSeconds() + 43_200) / 86_400;
	}

	/** Where a new Max period starts: where the current Max ends, else now. */
	public Instant maxStart() {
		return max ? maxUntil : now;
	}

	/**
	 * Where a new Pro period starts: after Max and after any Pro that continues it, or where the current Pro ends, else
	 * now. Null = the member has Pro with no end (nothing to add).
	 */
	public static Instant proStart(List<Entitlement> live, Instant now) {
		List<Entitlement> maxRows = live.stream().filter(Entitlement::isMax).toList();
		Instant anchor = maxRows.stream().anyMatch(e -> e.isActive(now)) ? chainEnd(maxRows, now) : now;
		if (anchor == null) {
			return null;
		}
		return chainEnd(live.stream().filter(e -> !e.isMax()).toList(), anchor);
	}

	/**
	 * End of the uninterrupted run of {@code rows} that contains {@code from}: {@code from} itself when no row covers
	 * it, null when the run reaches a row with no end.
	 */
	public static Instant chainEnd(List<Entitlement> rows, Instant from) {
		Instant end = from;
		boolean extended = true;
		while (extended) {
			extended = false;
			for (Entitlement e : rows) {
				if (covers(e, end)) {
					if (e.expiresAt() == null) {
						return null;
					}
					end = e.expiresAt();
					extended = true;
				}
			}
		}
		return end;
	}

	private static boolean covers(Entitlement e, Instant at) {
		return e.revokedAt() == null && !e.startsAt().isAfter(at) && (e.expiresAt() == null || e.expiresAt().isAfter(at));
	}

	/**
	 * Pro kept while Max runs: {@code days} of it (0 when {@code lifetime}), resuming at {@code resumesAt} (when Max
	 * ends).
	 */
	public record Keep(long days, boolean lifetime, Instant resumesAt) {
	}

	/** A Pro row moved by a Max grant: its period before and after. */
	public record Shift(Entitlement row, Instant newStartsAt, Instant newExpiresAt) {
	}

	/**
	 * Freezing Pro for a Max period that starts at {@code maxStart} and lasts {@code length}: every live time-limited
	 * Pro row still running at {@code maxStart} ends {@code length} later; one that starts at or after it also starts
	 * {@code length} later. Rows that ended before, lifetime rows and Max rows do not move.
	 */
	public static List<Shift> freeze(List<Entitlement> live, Instant maxStart, Duration length) {
		List<Shift> shifts = new ArrayList<>();
		for (Entitlement e : live) {
			if (e.isMax() || e.revokedAt() != null || e.expiresAt() == null || !e.expiresAt().isAfter(maxStart)) {
				continue;
			}
			Instant newStart = e.startsAt().isBefore(maxStart) ? e.startsAt() : e.startsAt().plus(length);
			shifts.add(new Shift(e, newStart, e.expiresAt().plus(length)));
		}
		return shifts;
	}

	/** Time-limited Pro still to come after {@code from}; periods that overlap count once. */
	public static Duration proLeft(List<Entitlement> live, Instant from) {
		List<Entitlement> rows = live.stream()
			.filter(e -> !e.isMax() && e.revokedAt() == null && e.expiresAt() != null && e.expiresAt().isAfter(from))
			.sorted(java.util.Comparator.comparing(Entitlement::startsAt))
			.toList();
		Duration left = Duration.ZERO;
		Instant counted = from;
		for (Entitlement e : rows) {
			Instant start = e.startsAt().isAfter(counted) ? e.startsAt() : counted;
			if (e.expiresAt().isAfter(start)) {
				left = left.plus(Duration.between(start, e.expiresAt()));
				counted = e.expiresAt();
			}
		}
		return left;
	}

	/**
	 * What buying Max of {@code months} + {@code days} now does to the member's Pro: "Pro còn N ngày của bạn được giữ,
	 * chạy tiếp từ dd/MM/yyyy". All the Pro left after the Max start is kept. Null when there is no Pro to keep.
	 */
	public static Keep keepFor(List<Entitlement> live, Instant now, int months, int days) {
		Instant start = of(live, now).maxStart();
		Instant maxEnd = start.atOffset(java.time.ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		if (live.stream().anyMatch(e -> !e.isMax() && e.revokedAt() == null && e.expiresAt() == null)) {
			return new Keep(0, true, maxEnd);
		}
		long kept = days(proLeft(live, start));
		return kept > 0 ? new Keep(kept, false, maxEnd) : null;
	}

}
