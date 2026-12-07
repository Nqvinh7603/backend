package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ProTrialUsed;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.pro.domain.TrialAllowance;
import com.vinhnq.api.pro.domain.TrialUsage;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.TrialRepository;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Pro trial of members without Pro (05/12/2026): a few distinct Pro items per Vietnam day, so a new member feels Pro
 * before being asked to pay. Callers check Pro first; this service only counts. Per member, the advisory lock of
 * {@link EntitlementRepository#lockUser} serializes the check-and-insert, so parallel requests never exceed a limit, and
 * the same item again on the same day is free (idempotent).
 */
@Service
public class TrialService {

	private final TrialRepository trials;

	private final EntitlementRepository locks;

	private final ProTrialProperties limits;

	private final ProProperties pro;

	private final ApplicationEventPublisher events;

	private final Clock clock = Clock.systemUTC();

	TrialService(TrialRepository trials, EntitlementRepository locks, ProTrialProperties limits, ProProperties pro,
			ApplicationEventPublisher events) {
		this.trials = trials;
		this.locks = locks;
		this.limits = limits;
		this.pro = pro;
		this.events = events;
	}

	@Transactional
	public TrialOutcome use(long userId, TrialKind kind, String item) {
		return use(userId, kind, item, clock.instant());
	}

	/**
	 * Unlocks {@code item} for today, or says the day's trial of this kind is used up. A {@link TrialKind#MOCK_ANSWER}
	 * needs that day's {@link TrialKind#MOCK} first. {@code now} is a parameter so tests can cross Vietnam midnight.
	 */
	@Transactional
	public TrialOutcome use(long userId, TrialKind kind, String item, Instant now) {
		LocalDate day = day(now);
		Instant resetAt = resetAt(day);
		int limit = limit(kind);
		locks.lockUser(userId);
		Map<TrialKind, Integer> counts = trials.counts(userId, day);
		int used = counts.getOrDefault(kind, 0);
		if (trials.exists(userId, day, kind, item)) {
			return new TrialOutcome(true, false, used, limit, resetAt);
		}
		boolean mockStarted = counts.getOrDefault(TrialKind.MOCK, 0) > 0;
		if (used >= limit || (kind == TrialKind.MOCK_ANSWER && !mockStarted)) {
			return new TrialOutcome(false, false, used, limit, resetAt);
		}
		if (Impersonation.active()) {
			// The owner signed in as this member: same answer, but today's trial is not spent.
			return new TrialOutcome(true, false, used, limit, resetAt);
		}
		if (trials.insert(userId, day, kind, item, now) && kind != TrialKind.MOCK_ANSWER) {
			events.publishEvent(new ProTrialUsed(userId, kind, item));
		}
		return new TrialOutcome(true, false, used + 1, limit, resetAt);
	}

	/** Whether {@code item} was unlocked today or yesterday (polling a run queued before midnight). Counts nothing. */
	@Transactional(readOnly = true)
	public boolean unlocked(long userId, TrialKind kind, String item) {
		LocalDate today = day(clock.instant());
		return trials.existsBetween(userId, today.minusDays(1), today, kind, item);
	}

	/** Whether {@code item} was already unlocked today (opening it again is free). */
	@Transactional(readOnly = true)
	public boolean unlockedToday(long userId, TrialKind kind, String item) {
		return trials.exists(userId, day(clock.instant()), kind, item);
	}

	@Transactional(readOnly = true)
	public TrialUsage usage(long userId) {
		return usage(userId, clock.instant());
	}

	@Transactional(readOnly = true)
	public TrialUsage usage(long userId, Instant now) {
		LocalDate day = day(now);
		Map<TrialKind, Integer> counts = trials.counts(userId, day);
		return new TrialUsage(count(counts, TrialKind.ANSWER), count(counts, TrialKind.CODE),
				count(counts, TrialKind.MOCK), count(counts, TrialKind.POST), resetAt(day));
	}

	/** The daily allowance of a member without Pro (config only, no database). */
	public TrialAllowance allowance() {
		return new TrialAllowance(limits.answersPerDay(), limits.codePerDay(), limits.mocksPerDay(),
				limits.postsPerDay());
	}

	@Transactional
	public int purgeOld() {
		return trials.deleteBefore(day(clock.instant()).minusDays(pro.viewRetention().toDays()));
	}

	private TrialUsage.Count count(Map<TrialKind, Integer> counts, TrialKind kind) {
		return new TrialUsage.Count(counts.getOrDefault(kind, 0), limit(kind));
	}

	private int limit(TrialKind kind) {
		return switch (kind) {
			case ANSWER -> limits.answersPerDay();
			case CODE -> limits.codePerDay();
			case MOCK -> limits.mocksPerDay();
			case MOCK_ANSWER -> limits.mockAnswers();
			case POST -> limits.postsPerDay();
		};
	}

	private LocalDate day(Instant now) {
		return LocalDate.ofInstant(now, pro.dayZone());
	}

	private Instant resetAt(LocalDate day) {
		return day.plusDays(1).atStartOfDay(pro.dayZone()).toInstant();
	}

}
