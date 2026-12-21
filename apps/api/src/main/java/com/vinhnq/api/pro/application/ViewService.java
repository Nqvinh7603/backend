package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.AlertKind;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.pro.domain.ViewOutcome;
import com.vinhnq.api.pro.domain.ViewRequest;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.ViewRepository;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Daily limit and view log for full answers of Pro questions. The web proxy calls this before it serves such a
 * page, so the count cannot be skipped by blocking a browser request. Per user, an advisory lock serializes the
 * check-and-insert, so parallel requests never exceed the limit.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ViewService {

	private final ViewRepository views;

	private final EntitlementRepository locks;

	private final EntitlementService entitlements;

	private final ProProperties properties;

	private final ProHasher hasher;

	private final TrialService trials;

	private final Clock clock = Clock.systemUTC();

	/**
	 * A member without Pro opens the answer with a Pro trial use instead (not logged as a Pro view).
	 * @throws ProException 403 pro_required when the user is not Pro and today's trial is used up, or the question is
	 *     pro_only or max (never opened with a trial); 403 max_required when the question is max and the member does
	 *     not read Max-only questions (Pro alone is not enough, see {@code MaxQuestions})
	 * @return blocked (with the next local midnight) when a new question would exceed today's limit; a LIMIT_HIT
	 *     alert is recorded then
	 */
	@Transactional
	public ViewOutcome record(long userId, Set<Permission> permissions, String sessionId, ViewRequest view) {
		ProStatus status = entitlements.status(userId, permissions);
		if (status.bypass()) {
			return new ViewOutcome(true, true, 0, properties.dailyLimit(), null);
		}
		if (view.maxOnly() && !status.maxQuestions()) {
			throw status.isPro() ? ProException.maxRequired() : ProException.proRequired();
		}
		if (!status.isPro()) {
			if (view.proOnly()) {
				throw ProException.proRequired();
			}
			TrialOutcome trial = trials.use(userId, view.mock() ? TrialKind.MOCK_ANSWER : TrialKind.ANSWER,
					view.question());
			if (!trial.allowed()) {
				throw ProException.trialUsedUp();
			}
			return ViewOutcome.trial(trial);
		}
		Instant now = clock.instant();
		LocalDate day = LocalDate.ofInstant(now, properties.dayZone());
		int limit = properties.dailyLimit();
		locks.lockUser(userId);
		boolean known = views.countedToday(userId, day, view.question());
		int count = views.distinctToday(userId, day);
		// The owner signed in as this member: same decision, but no question_view row and no sharing alerts.
		boolean dryRun = Impersonation.active();
		if (!known && count >= limit) {
			Instant resetAt = day.plusDays(1).atStartOfDay(properties.dayZone()).toInstant();
			if (!dryRun) {
				views.addAlert(userId, AlertKind.LIMIT_HIT, day, "limit " + limit);
			}
			return ViewOutcome.blocked(count, limit, resetAt);
		}
		if (dryRun) {
			return new ViewOutcome(true, false, count, limit, null);
		}
		String sessionHash = hasher.hash("session", sessionId == null ? "none" : sessionId);
		views.upsert(userId, day, view.question(), sessionHash, hasher.hash("ip", view.ip()), view.country(),
				hasher.hash("ua", view.userAgent()), now);
		if (!known) {
			count++;
		}
		checkSharing(userId, day, now);
		return new ViewOutcome(true, false, count, limit, null);
	}

	private void checkSharing(long userId, LocalDate day, Instant now) {
		int countries = views.distinctCountries(userId, day);
		if (countries > properties.alertMaxCountries()) {
			views.addAlert(userId, AlertKind.MULTI_COUNTRY, day, countries + " countries");
		}
		int sessions = views.distinctSessions(userId, day);
		if (sessions > properties.alertMaxSessions()) {
			views.addAlert(userId, AlertKind.MULTI_SESSION, day, sessions + " sessions");
		}
		int burst = views.distinctSince(userId, now.minus(properties.burstWindow()));
		if (burst > properties.burstCount()) {
			views.addAlert(userId, AlertKind.BURST, day,
					burst + " questions in " + properties.burstWindow().toMinutes() + " min");
		}
	}

	@Transactional
	public int purgeOld() {
		LocalDate cutoff = LocalDate.ofInstant(clock.instant().minus(properties.viewRetention()), properties.dayZone());
		return views.deleteBefore(cutoff);
	}

}
