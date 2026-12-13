package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.persistence.CheckoutSignalsRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.atomic.AtomicReference;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Two honest hints on checkout and /pro (owner decision 13/12/2026, no fake numbers, no countdowns):
 * <ul>
 * <li>"N người đã mở Pro tuần này": N = distinct members with a confirmed Pro / Max order in the last
 * {@link #WINDOW}, counted in the database and kept {@link #TTL} in memory; hidden (null) below {@link #MIN_SHOWN} so
 * the line never looks empty.</li>
 * <li>"Hợp cho buổi phỏng vấn sắp tới" on the 7-day plan: the member's prep plan has an interview date within
 * {@link #INTERVIEW_SOON_DAYS} days (today included). A badge only: it never picks a plan or creates an order.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class CheckoutSignals {

	static final Duration WINDOW = Duration.ofDays(7);

	static final Duration TTL = Duration.ofMinutes(10);

	static final int MIN_SHOWN = 3;

	static final int INTERVIEW_SOON_DAYS = 10;

	private final CheckoutSignalsRepository repository;

	private final ProProperties properties;

	private final Clock clock;

	private final AtomicReference<Cached> cache = new AtomicReference<>();

	private record Cached(long count, Instant at) {
	}

	/** Members who paid for Pro in the last 7 days, or null when fewer than {@link #MIN_SHOWN}. */
	@Transactional(readOnly = true)
	public Integer paidThisWeek() {
		Instant now = clock.instant();
		Cached cached = cache.get();
		if (cached == null || !cached.at().plus(TTL).isAfter(now)) {
			cached = new Cached(repository.paidMembersBetween(now.minus(WINDOW), now.plusSeconds(1)), now);
			cache.set(cached);
		}
		return shown(cached.count());
	}

	/** Drops the cached count (tests, and nothing else needs it fresher than {@link #TTL}). */
	void forget() {
		cache.set(null);
	}

	static Integer shown(long count) {
		return count < MIN_SHOWN ? null : (int) Math.min(count, Integer.MAX_VALUE);
	}

	/** Whether the member's interview (prep plan) is today or within the next {@link #INTERVIEW_SOON_DAYS} days. */
	@Transactional(readOnly = true)
	public boolean interviewSoon(long userId) {
		LocalDate today = LocalDate.ofInstant(clock.instant(), properties.dayZone());
		return repository.interviewDate(userId).map(date -> soon(date, today)).orElse(false);
	}

	static boolean soon(LocalDate interview, LocalDate today) {
		long days = ChronoUnit.DAYS.between(today, interview);
		return days >= 0 && days <= INTERVIEW_SOON_DAYS;
	}

}
