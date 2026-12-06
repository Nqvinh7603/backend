package com.vinhnq.api.referral.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ReferralRulesTest {

	static final Instant NOW = Instant.parse("2026-12-06T05:00:00Z"); // 12:00 in Vietnam

	@Test
	void givenDaysEarned_whenRewarded_thenSevenUntilTheLifetimeCap_andTheLastOneIsCut() {
		assertThat(ReferralRules.referrerDays(0, 0)).isEqualTo(7);
		assertThat(ReferralRules.referrerDays(3, 53)).isEqualTo(7);
		assertThat(ReferralRules.referrerDays(0, 56)).isEqualTo(4);
		assertThat(ReferralRules.referrerDays(0, 60)).isZero();
		assertThat(ReferralRules.referrerDays(0, 75)).isZero();
	}

	@Test
	void givenTenRewardsThisMonth_whenRewarded_thenZeroWhateverIsLeft() {
		assertThat(ReferralRules.referrerDays(9, 0)).isEqualTo(7);
		assertThat(ReferralRules.referrerDays(10, 0)).isZero();
	}

	@Test
	void givenReferrer_whenThreeDaysOldWithFiveQuestions_thenEligible_otherwiseNot() {
		Instant threeDaysAgo = NOW.minus(Duration.ofDays(3));
		assertThat(ReferralRules.referrerEligible(threeDaysAgo, 5, NOW)).isTrue();
		assertThat(ReferralRules.referrerEligible(threeDaysAgo.plusSeconds(1), 5, NOW)).isFalse();
		assertThat(ReferralRules.referrerEligible(threeDaysAgo, 4, NOW)).isFalse();
		assertThat(ReferralRules.referrerEligible(null, 50, NOW)).isFalse();
	}

	@Test
	void givenLearning_whenFiveQuestionsOnTwoDays_thenActivated_otherwiseNot() {
		assertThat(ReferralRules.activated(new Learning(5, 2))).isTrue();
		assertThat(ReferralRules.activated(new Learning(4, 3))).isFalse();
		assertThat(ReferralRules.activated(new Learning(9, 1))).isFalse();
		assertThat(ReferralRules.deadline(NOW)).isEqualTo(NOW.plus(Duration.ofDays(14)));
	}

	@Test
	void givenAnswers_whenCounting_thenOnlyTheWindow_andVietnamDays() {
		Instant from = NOW.minus(Duration.ofDays(2));
		long before = from.minus(Duration.ofDays(1)).toEpochMilli();
		long sameVietnamDayEarlier = Instant.parse("2026-12-03T17:30:00Z").toEpochMilli(); // 04/12 00:30 VN
		long day2 = NOW.minus(Duration.ofDays(1)).toEpochMilli();
		long after = NOW.plus(Duration.ofHours(1)).toEpochMilli();
		Map<String, Long> answers = Map.of("kb-a", before, "kb-b", sameVietnamDayEarlier, "kb-c", day2, "kb-d", day2,
				"kb-e", after);

		Learning learning = LearningCounter.between(answers, Map.of(), from, NOW);

		assertThat(learning).isEqualTo(new Learning(3, 2));
	}

	@Test
	void givenDayLogs_whenCounting_thenActiveDaysInTheWindowOnly() {
		Instant from = NOW.minus(Duration.ofDays(5));
		LocalDate today = LocalDate.ofInstant(NOW, ReferralRules.ZONE);
		Map<String, Integer> days = Map.of(today.toString(), 3, today.minusDays(1).toString(), 0,
				today.minusDays(4).toString(), 1, today.minusDays(9).toString(), 5, "junk", 4);

		assertThat(LearningCounter.between(Map.of(), days, from, NOW)).isEqualTo(new Learning(0, 2));
	}

	@Test
	void sameMailboxIgnoresCaseTagsAndGmailDots() {
		assertThat(ReferralRules.sameMailbox("John.Doe@gmail.com", "johndoe+x@googlemail.com")).isTrue();
		assertThat(ReferralRules.sameMailbox("a+1@example.com", "A@example.com")).isTrue();
		assertThat(ReferralRules.sameMailbox("a.b@example.com", "ab@example.com")).isFalse();
		assertThat(ReferralRules.sameMailbox("a@example.com", null)).isFalse();
	}

	@Test
	void codeParsingAcceptsLinkFormAndRejectsJunk() {
		assertThat(ReferralCode.parse("R-ABCD2345")).isEqualTo("abcd2345");
		assertThat(ReferralCode.parse("abcd2345")).isEqualTo("abcd2345");
		assertThat(ReferralCode.parse("abcd1234")).isNull();
		assertThat(ReferralCode.parse("abc")).isNull();
		assertThat(ReferralCode.parse(null)).isNull();
		assertThat(ReferralCode.generate()).matches("[a-z2-7]{8}");
	}

}
