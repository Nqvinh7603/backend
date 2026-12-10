package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.domain.UpsellPolicy;
import com.vinhnq.api.activation.persistence.OnboardingRepository;
import com.vinhnq.api.activation.persistence.UpsellRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Upsell cap (09/12/2026; 29 members saw ~50 upsells each in 10 days). The web asks before it renders an upsell:
 * <ul>
 * <li>a lock on Pro content the member opened ({@code proactive} false) always shows; it marks that the member opened
 * Pro content, which ends the quiet period</li>
 * <li>a proactive upsell shows only after the {@link UpsellPolicy#QUIET} period and only for the surface that holds
 * the member's Vietnam day ({@code upsell_day}): one surface a day, across devices</li>
 * </ul>
 * upsell_shown is counted here, only for an upsell that will render. Nothing is written while the owner impersonates.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class UpsellService {

	/** Days of upsell_day kept (enough for "how often did members see one" questions). */
	static final int KEEP_DAYS = 30;

	private final UpsellRepository upsells;

	private final OnboardingRepository onboarding;

	private final FunnelService funnel;

	private final Clock clock = Clock.systemUTC();

	/** @return whether the upsell may render now */
	@Transactional
	public boolean claim(long userId, String surface, boolean proactive) {
		return claim(userId, surface, proactive, clock.instant());
	}

	/** {@code now} is a parameter so tests can cross days. */
	@Transactional
	public boolean claim(long userId, String surface, boolean proactive, Instant now) {
		String detail = FunnelEvent.detail(surface);
		String key = detail.isEmpty() ? "other" : detail;
		boolean impersonating = Impersonation.active();
		if (!proactive) {
			if (!impersonating) {
				onboarding.ensure(userId);
				onboarding.markProOpened(userId, now);
				funnel.record(userId, FunnelEvent.UPSELL_SHOWN, key, now);
			}
			return true;
		}
		OnboardingRepository.Row row = onboarding.find(userId)
			.orElseThrow(() -> new NotFoundException("No user " + userId));
		Instant proOpenedAt = onboarding.welcome(userId).map(OnboardingRepository.WelcomeRow::proOpenedAt).orElse(null);
		if (UpsellPolicy.quiet(row.createdAt(), proOpenedAt, now)) {
			return false;
		}
		LocalDate day = LocalDate.ofInstant(now, FunnelService.ZONE);
		if (impersonating) {
			return upsells.holder(userId, day).map(key::equals).orElse(true);
		}
		if (!key.equals(upsells.claim(userId, day, key, now))) {
			return false;
		}
		funnel.record(userId, FunnelEvent.UPSELL_SHOWN, key, now);
		return true;
	}

	/** A Pro trial was used: the member reached for Pro content themselves. */
	@Transactional
	public void proOpened(long userId) {
		onboarding.ensure(userId);
		onboarding.markProOpened(userId, clock.instant());
	}

	@Transactional
	public int purge() {
		return upsells.deleteBefore(LocalDate.ofInstant(clock.instant(), FunnelService.ZONE).minusDays(KEEP_DAYS));
	}

}
