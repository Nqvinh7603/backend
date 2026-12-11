package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The pure Max rules: time model (freeze / queue), prices and the feature matrix. */
class MaxRulesTest {

	private static final Instant NOW = Instant.parse("2026-12-20T05:00:00Z");

	private static final Duration DAY = Duration.ofDays(1);

	private long ids = 1;

	private Entitlement row(PlanTier plan, Instant start, Instant end) {
		return new Entitlement(ids++, 7, EntitlementSource.PAYMENT, start, end, null, null, null, start, null, plan);
	}

	private static Instant days(long n) {
		return NOW.plus(DAY.multipliedBy(n));
	}

	/** Applies a Max grant like EntitlementService.grantMax: freeze, then the Max row. */
	private List<Entitlement> withMax(List<Entitlement> live, long days) {
		Instant start = AccessTimeline.of(live, NOW).maxStart();
		Duration length = DAY.multipliedBy(days);
		List<Entitlement> out = new ArrayList<>(live);
		for (AccessTimeline.Shift s : AccessTimeline.freeze(live, start, length)) {
			out.replaceAll(e -> e.id() == s.row().id() ? new Entitlement(e.id(), e.userId(), e.source(), s.newStartsAt(),
					s.newExpiresAt(), null, null, null, e.createdAt(), null, e.plan()) : e);
		}
		out.add(row(PlanTier.MAX, start, start.plus(length)));
		return out;
	}

	@Test
	void givenPro50Days_whenMax30_thenProResumesAfterMaxWith50Days() {
		List<Entitlement> live = withMax(List.of(row(PlanTier.PRO, days(-10), days(50))), 30);
		AccessTimeline t = AccessTimeline.of(live, NOW);
		assertThat(t.max()).isTrue();
		assertThat(t.maxUntil()).isEqualTo(days(30));
		assertThat(t.frozenProDays()).isEqualTo(50);
		assertThat(t.accessUntil()).isEqualTo(days(80));
		assertThat(AccessTimeline.of(live, days(31)).max()).isFalse();
		assertThat(AccessTimeline.of(live, days(31)).accessUntil()).isEqualTo(days(80));
	}

	@Test
	void givenMax10DaysLeftAndFrozenPro_whenMax30More_thenMaxAppended_andProStillKeepsItsDays() {
		List<Entitlement> first = withMax(List.of(row(PlanTier.PRO, days(-30), days(40))), 10);
		List<Entitlement> second = withMax(first, 30);
		AccessTimeline t = AccessTimeline.of(second, NOW);
		assertThat(t.maxUntil()).isEqualTo(days(40));
		assertThat(t.frozenProDays()).isEqualTo(40);
	}

	@Test
	void givenQueuedProAfterMax_whenMoreMax_thenQueuedProMovesWhole() {
		List<Entitlement> live = new ArrayList<>(withMax(List.of(), 30));
		live.add(row(PlanTier.PRO, days(30), days(120)));
		List<Entitlement> more = withMax(live, 30);
		Entitlement pro = more.stream().filter(e -> !e.isMax()).findFirst().orElseThrow();
		assertThat(pro.startsAt()).isEqualTo(days(60));
		assertThat(pro.expiresAt()).isEqualTo(days(150));
	}

	@Test
	void givenLifetimePro_whenMax_thenNothingMoves_andLifetimeAfterMax() {
		List<Entitlement> life = List.of(row(PlanTier.PRO, days(-100), null));
		assertThat(AccessTimeline.freeze(life, NOW, DAY.multipliedBy(90))).isEmpty();
		AccessTimeline t = AccessTimeline.of(withMax(life, 90), NOW);
		assertThat(t.proAfterMaxLifetime()).isTrue();
		assertThat(t.proLifetime()).isTrue();
		assertThat(t.keepFor(1, 0).lifetime()).isTrue();
	}

	@Test
	void givenMaxAndFrozenPro_whenProBought_thenItStartsAfterBoth() {
		List<Entitlement> live = withMax(List.of(row(PlanTier.PRO, days(-1), days(50))), 30);
		assertThat(AccessTimeline.proStart(live, NOW)).isEqualTo(days(80));
		assertThat(AccessTimeline.proStart(withMax(List.of(), 30), NOW)).isEqualTo(days(30));
		assertThat(AccessTimeline.proStart(List.of(), NOW)).isEqualTo(NOW);
		assertThat(AccessTimeline.proStart(List.of(row(PlanTier.PRO, days(-1), null)), NOW)).isNull();
	}

	@Test
	void givenProOnly_whenPreviewingMax_thenKeepSaysDaysAndResumeDate() {
		AccessTimeline t = AccessTimeline.of(List.of(row(PlanTier.PRO, days(-1), days(50))), NOW);
		AccessTimeline.Keep keep = t.keepFor(1, 0);
		assertThat(keep.days()).isEqualTo(50);
		assertThat(keep.resumesAt()).isEqualTo(NOW.atOffset(java.time.ZoneOffset.UTC).plusMonths(1).toInstant());
		assertThat(AccessTimeline.of(List.of(), NOW).keepFor(1, 0)).isNull();
	}

	@Test
	void prices_lifetime20PercentRoundedDown_andTheLowestDiscountWins() {
		assertThat(MaxLaunch.lifetimePrice(99000)).isEqualTo(79000);
		assertThat(MaxLaunch.lifetimePrice(249000)).isEqualTo(199000);
		assertThat(MaxLaunch.lifetimePrice(699000)).isEqualTo(559000);
		assertThat(Price.of(249000, null, 174000, 199000).applied()).isEqualTo(Price.Applied.VOUCHER);
		assertThat(Price.of(249000, null, 224000, 199000).applied()).isEqualTo(Price.Applied.LIFETIME);
		assertThat(Price.of(249000, null, 199000, 199000).applied()).isEqualTo(Price.Applied.LIFETIME);
	}

	// decide(feature, staff, max, pro, started, trialsUsed): no Max launch argument, trials run before Max launches.

	@Test
	void givenFreeMember_whenNoItemStarted_thenOneTrialIsOffered() {
		FeatureAccess a = FeatureAccess.decide(Feature.REVIEW_PR, false, false, false, FeatureAccess.Started.NO, 0);
		assertThat(a.reason()).isEqualTo(FeatureAccess.Reason.TRIAL);
		assertThat(a.allowed()).isTrue();
		assertThat(a.trialsLimit()).isEqualTo(1);
		assertThat(a.trialsLeft()).isEqualTo(1);
	}

	@Test
	void givenFreeMember_whenTheirTrialIsSpent_thenAnotherItemIsLocked_butTheStartedOneStaysOpen() {
		FeatureAccess other = FeatureAccess.decide(Feature.INCIDENT_LAB, false, false, false, FeatureAccess.Started.NO, 1);
		assertThat(other.reason()).isEqualTo(FeatureAccess.Reason.LOCKED);
		assertThat(other.allowed()).isFalse();
		assertThat(other.trialsLeft()).isZero();
		FeatureAccess same = FeatureAccess.decide(Feature.INCIDENT_LAB, false, false, false, FeatureAccess.Started.TRIAL, 1);
		assertThat(same.reason()).isEqualTo(FeatureAccess.Reason.STARTED);
		assertThat(same.canWork()).isTrue();
	}

	@Test
	void givenProMember_whenTrialsUsed_thenThreeItemsThenLocked() {
		FeatureAccess.Started no = FeatureAccess.Started.NO;
		assertThat(FeatureAccess.decide(Feature.REVIEW_PR, false, false, true, no, 2).reason())
			.isEqualTo(FeatureAccess.Reason.TRIAL);
		FeatureAccess locked = FeatureAccess.decide(Feature.REVIEW_PR, false, false, true, no, 3);
		assertThat(locked.reason()).isEqualTo(FeatureAccess.Reason.LOCKED);
		assertThat(locked.trialsLimit()).isEqualTo(3);
	}

	@Test
	void givenStaffOrMax_whenAnyItem_thenOpenWithoutTrials() {
		FeatureAccess.Started no = FeatureAccess.Started.NO;
		assertThat(FeatureAccess.decide(Feature.REVIEW_PR, true, false, false, no, 9).reason())
			.isEqualTo(FeatureAccess.Reason.STAFF);
		FeatureAccess max = FeatureAccess.decide(Feature.PROJECT_FULL, false, true, false, no, 0);
		assertThat(max.reason()).isEqualTo(FeatureAccess.Reason.MAX);
		assertThat(max.canWork()).isTrue();
	}

	@Test
	void givenNoStaffOrMax_thenNotLaunchedIsNeverReturned() {
		for (Feature f : Feature.values()) {
			for (FeatureAccess.Started started : FeatureAccess.Started.values()) {
				for (int used = 0; used <= 4; used++) {
					for (boolean pro : new boolean[] { false, true }) {
						assertThat(FeatureAccess.decide(f, false, false, pro, started, used).reason())
							.isNotEqualTo(FeatureAccess.Reason.NOT_LAUNCHED);
					}
				}
			}
		}
	}

	@Test
	void givenItemStartedWithMaxThatEnded_whenNoTrialLeft_thenReadOnly_elseItContinuesAsATrial() {
		assertThat(FeatureAccess.decide(Feature.PROJECT_FULL, false, false, true, FeatureAccess.Started.WITH_MAX, 0)
			.readOnly()).isTrue();
		FeatureAccess trial = FeatureAccess.decide(Feature.REVIEW_PR, false, false, false,
				FeatureAccess.Started.WITH_MAX, 0);
		assertThat(trial.reason()).isEqualTo(FeatureAccess.Reason.TRIAL);
		assertThat(trial.readOnly()).isFalse();
	}

}
