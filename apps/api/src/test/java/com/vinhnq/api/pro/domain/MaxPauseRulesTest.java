package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;
import org.junit.jupiter.api.Test;

/** Property: whatever Pro a member has, buying Max (once or more) never lowers the Pro time they have left. */
class MaxPauseRulesTest {

	private static final Instant NOW = Instant.parse("2026-12-22T05:00:00Z");

	private long ids = 1;

	private Entitlement row(PlanTier plan, EntitlementSource source, Instant start, Instant end) {
		return new Entitlement(ids++, 7, source, start, end, null, null, null, start, null, plan);
	}

	private static Instant hours(long n) {
		return NOW.plus(Duration.ofHours(n));
	}

	/** Buys Max like EntitlementService.grantMax: freeze, then the Max row. */
	private List<Entitlement> buyMax(List<Entitlement> live, int months, int days) {
		Instant start = AccessTimeline.of(live, NOW).maxStart();
		Instant end = start.atOffset(ZoneOffset.UTC).plusMonths(months).plusDays(days).toInstant();
		List<Entitlement> out = new ArrayList<>(live);
		for (AccessTimeline.Shift s : AccessTimeline.freeze(live, start, Duration.between(start, end))) {
			out.replaceAll(e -> e.id() == s.row().id() ? new Entitlement(e.id(), e.userId(), e.source(), s.newStartsAt(),
					s.newExpiresAt(), null, null, null, e.createdAt(), null, e.plan()) : e);
		}
		out.add(row(PlanTier.MAX, EntitlementSource.PAYMENT, start, end));
		return out;
	}

	/** 0 to 5 Pro rows of any source: running, queued, overlapping, with gaps, some already over. */
	private List<Entitlement> randomPro(Random random) {
		EntitlementSource[] sources = { EntitlementSource.PAYMENT, EntitlementSource.GIFT, EntitlementSource.MANUAL,
				EntitlementSource.INVITE, EntitlementSource.REFERRAL };
		List<Entitlement> rows = new ArrayList<>();
		for (int i = random.nextInt(6); i > 0; i--) {
			long start = random.nextInt(-9_000, 9_000);
			rows.add(row(PlanTier.PRO, sources[random.nextInt(sources.length)], hours(start),
					hours(start + 1 + random.nextInt(9_000))));
		}
		return rows;
	}

	@Test
	void givenAnyMixOfPro_whenMaxIsBoughtOnceOrMore_thenProTimeLeftAfterMaxEqualsProTimeLeftBefore() {
		for (int seed = 0; seed < 2_000; seed++) {
			Random random = new Random(seed);
			List<Entitlement> live = randomPro(random);
			Duration before = AccessTimeline.proLeft(live, NOW);
			for (int buys = 1 + random.nextInt(3); buys > 0; buys--) {
				int months = random.nextInt(13);
				int days = months == 0 ? 7 : 0;
				AccessTimeline.Keep keep = AccessTimeline.keepFor(live, NOW, months, days);
				live = buyMax(live, months, days);
				Instant maxEnd = AccessTimeline.of(live, NOW).maxUntil();
				assertThat(AccessTimeline.proLeft(live, maxEnd)).as("seed %d", seed).isEqualTo(before);
				// What checkout promised is what happened.
				assertThat(keep == null ? 0 : keep.days()).as("seed %d", seed).isEqualTo(AccessTimeline.days(before));
				if (keep != null) {
					assertThat(keep.resumesAt()).as("seed %d", seed).isEqualTo(maxEnd);
				}
			}
		}
	}

	@Test
	void givenOverlappingPaidAndGiftedPro_whenPreviewingMax_thenSharedDaysCountOnce() {
		List<Entitlement> live = List.of(row(PlanTier.PRO, EntitlementSource.PAYMENT, hours(-24), hours(24 * 30)),
				row(PlanTier.PRO, EntitlementSource.GIFT, hours(24 * 10), hours(24 * 40)));
		assertThat(AccessTimeline.keepFor(live, NOW, 1, 0).days()).isEqualTo(40);
	}

	@Test
	void givenLifetimeProAndAGift_whenPreviewingMax_thenLifetimeIsKept() {
		List<Entitlement> live = List.of(row(PlanTier.PRO, EntitlementSource.PAYMENT, hours(-24), null),
				row(PlanTier.PRO, EntitlementSource.GIFT, hours(-24), hours(24)));
		assertThat(AccessTimeline.keepFor(live, NOW, 1, 0).lifetime()).isTrue();
	}

	@Test
	void givenNoPro_whenPreviewingMax_thenNothingToKeep() {
		assertThat(AccessTimeline.keepFor(List.of(), NOW, 1, 0)).isNull();
	}

}
