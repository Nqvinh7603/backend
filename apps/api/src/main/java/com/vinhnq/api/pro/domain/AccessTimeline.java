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
 * <li>Since 12/12/2026 paid Pro is credited instead ({@link MaxCredit}): the credited rows are used up at A
 * ({@link #upgrade}) and only the unpaid Pro (gifted, manual, bonus…) is frozen and resumes after Max.</li>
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
	 * What buying Max of {@code months} + {@code days} now does to the member's Pro: "Pro còn N ngày của bạn được giữ,
	 * chạy tiếp từ dd/MM/yyyy". Null when there is no Pro to keep.
	 */
	public Keep keepFor(int months, int days) {
		Instant maxEnd = maxStart().atOffset(java.time.ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		if (max) {
			return proAfterMax ? new Keep(frozenProDays(), proAfterMaxLifetime(), maxEnd) : null;
		}
		if (!active) {
			return null;
		}
		return new Keep(lifetime ? 0 : days(Duration.between(now, accessUntil)), lifetime, maxEnd);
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
		return upgrade(live, maxStart, length, java.util.Set.of()).shifts();
	}

	/**
	 * A Max grant from {@code maxStart} for {@code length} that uses up the {@code credited} Pro rows ({@link MaxCredit}):
	 * a credited row running at {@code maxStart} ends there ({@code cut}), one starting at or after it is dropped
	 * ({@code dropped}). Every other time-limited Pro row still running at {@code maxStart} is frozen as in
	 * {@link #freeze}; one that starts later moves by {@code length} minus the credited time used up before it, so the
	 * unpaid Pro resumes right after Max with no gap.
	 */
	public static Upgrade upgrade(List<Entitlement> live, Instant maxStart, Duration length,
			java.util.Set<Long> credited) {
		List<Entitlement> cut = new ArrayList<>();
		List<Entitlement> dropped = new ArrayList<>();
		List<Entitlement> kept = new ArrayList<>();
		for (Entitlement e : live) {
			if (e.isMax() || e.revokedAt() != null || e.expiresAt() == null || !e.expiresAt().isAfter(maxStart)) {
				continue;
			}
			if (credited.contains(e.id())) {
				(e.startsAt().isBefore(maxStart) ? cut : dropped).add(e);
			}
			else {
				kept.add(e);
			}
		}
		List<Shift> shifts = new ArrayList<>();
		for (Entitlement e : kept) {
			if (e.startsAt().isBefore(maxStart)) {
				shifts.add(new Shift(e, e.startsAt(), e.expiresAt().plus(length)));
				continue;
			}
			Duration move = length.minus(usedBefore(cut, dropped, maxStart, e.startsAt()));
			if (!move.isZero()) {
				shifts.add(new Shift(e, e.startsAt().plus(move), e.expiresAt().plus(move)));
			}
		}
		return new Upgrade(shifts, cut, dropped);
	}

	/** Credited time between {@code maxStart} and {@code until}: it no longer comes before a row that started there. */
	private static Duration usedBefore(List<Entitlement> cut, List<Entitlement> dropped, Instant maxStart,
			Instant until) {
		Duration used = Duration.ZERO;
		for (List<Entitlement> rows : List.of(cut, dropped)) {
			for (Entitlement c : rows) {
				Instant from = c.startsAt().isAfter(maxStart) ? c.startsAt() : maxStart;
				Instant to = c.expiresAt().isBefore(until) ? c.expiresAt() : until;
				if (to.isAfter(from)) {
					used = used.plus(Duration.between(from, to));
				}
			}
		}
		return used;
	}

	/** What a Max grant does to Pro: rows moved, credited rows ended at the Max start, credited rows dropped. */
	public record Upgrade(List<Shift> shifts, List<Entitlement> cut, List<Entitlement> dropped) {
	}

	/**
	 * Pro kept while a Max of {@code months} + {@code days} bought now runs, when the {@code credited} rows are used
	 * up: the unpaid Pro time left after the Max start, resuming when that Max ends. Null when nothing is kept.
	 */
	public static Keep keepAfterUpgrade(List<Entitlement> live, Instant now, int months, int days,
			java.util.Set<Long> credited) {
		Instant start = of(live, now).maxStart();
		Instant maxEnd = start.atOffset(java.time.ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		boolean lifetime = false;
		Duration kept = Duration.ZERO;
		for (Entitlement e : live) {
			if (e.isMax() || e.revokedAt() != null || credited.contains(e.id())) {
				continue;
			}
			if (e.expiresAt() == null) {
				lifetime = true;
				continue;
			}
			Instant from = e.startsAt().isAfter(start) ? e.startsAt() : start;
			if (e.expiresAt().isAfter(from)) {
				kept = kept.plus(Duration.between(from, e.expiresAt()));
			}
		}
		long keptDays = days(kept);
		return lifetime || keptDays > 0 ? new Keep(lifetime ? 0 : keptDays, lifetime, maxEnd) : null;
	}

}
