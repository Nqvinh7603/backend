package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.content.domain.Access;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The fairness rule for Max-only questions and who reads each access level, without a database. */
class MaxQuestionsRulesTest {

	private static final Instant CUTOFF = MaxQuestions.PAID_PRO_CUTOFF;

	private static final Instant NOW = CUTOFF.plus(30, ChronoUnit.DAYS);

	private static Entitlement row(EntitlementSource source, PlanTier plan, Instant createdAt, Instant expiresAt) {
		return new Entitlement(1, 1, source, createdAt, expiresAt, null, null, null, createdAt, null, plan);
	}

	@Test
	void cutoffIsMidnightOf22December2026InVietnam() {
		assertThat(CUTOFF).isEqualTo(Instant.parse("2026-12-21T17:00:00Z"));
	}

	@Test
	void givenPaidProBoughtBeforeTheCutoffStillRunning_thenGrandfathered() {
		assertThat(MaxQuestions.grandfathered(
				List.of(row(EntitlementSource.PAYMENT, PlanTier.PRO, CUTOFF.minusSeconds(1), null)), NOW))
			.isTrue();
	}

	@Test
	void givenPaidProBoughtAtOrAfterTheCutoff_thenNot() {
		assertThat(MaxQuestions.grandfathered(List.of(row(EntitlementSource.PAYMENT, PlanTier.PRO, CUTOFF, null)), NOW))
			.isFalse();
	}

	@Test
	void givenGiftedGrantedOrExpiredPro_thenNot() {
		Instant early = CUTOFF.minus(10, ChronoUnit.DAYS);
		for (EntitlementSource source : List.of(EntitlementSource.GIFT, EntitlementSource.MANUAL, EntitlementSource.INVITE,
				EntitlementSource.REFERRAL, EntitlementSource.CONTRIBUTION)) {
			assertThat(MaxQuestions.grandfathered(List.of(row(source, PlanTier.PRO, early, null)), NOW)).isFalse();
		}
		assertThat(MaxQuestions.grandfathered(
				List.of(row(EntitlementSource.PAYMENT, PlanTier.PRO, early, NOW.minusSeconds(1))), NOW))
			.isFalse();
	}

	@Test
	void accessLevels_whoReadsWhat() {
		assertThat(Access.FREE.readableBy(false, false)).isTrue();
		assertThat(Access.PRO.readableBy(true, false)).isTrue();
		assertThat(Access.PRO_ONLY.readableBy(false, false)).isFalse();
		assertThat(Access.MAX.readableBy(true, false)).isFalse();
		assertThat(Access.MAX.readableBy(true, true)).isTrue();
		assertThat(Access.fromKey("max")).isEqualTo(Access.MAX);
	}

}
