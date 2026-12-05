package com.vinhnq.api.referral.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ReferralRulesTest {

	@Test
	void referrerDaysRespectBothMonthlyCaps() {
		assertThat(ReferralRules.referrerDays(0, 0)).isEqualTo(7);
		assertThat(ReferralRules.referrerDays(4, 28)).isEqualTo(2);
		assertThat(ReferralRules.referrerDays(5, 30)).isZero();
		assertThat(ReferralRules.referrerDays(10, 0)).isZero();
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
