package com.vinhnq.api.mail.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Production numbers: bulk cap 80, study reserve 15, provider 100 a day with 20 kept for account and payment mail. */
class BulkQuotaTest {

	private static BulkQuota quota(long campaigns, long study, long other, long providerUsed) {
		return new BulkQuota(campaigns, study, other, 80, 15, 100 - providerUsed - 20);
	}

	@Test
	void givenNothingSent_thenCampaignsStopAtTheReserve_andStudyMailMayUseAll() {
		assertThat(quota(0, 0, 0, 0).remaining()).isEqualTo(65);
		assertThat(quota(0, 0, 0, 0).studyRoom()).isEqualTo(80);
	}

	@Test
	void givenACampaignFilledItsShare_thenStudyMailStillHasFifteenPlaces() {
		assertThat(quota(64, 0, 0, 64).remaining()).isEqualTo(1);
		BulkQuota full = quota(65, 0, 0, 65);
		assertThat(full.remaining()).isZero();
		assertThat(full.studyRoom()).isEqualTo(15);
		assertThat(quota(65, 15, 0, 80).studyRoom()).isZero();
	}

	@Test
	void givenAccountAndPaymentMailTookProviderRoom_thenBulkMailGivesWay() {
		// 30 transactional + 40 campaign: 10 study mails fit before the 20 kept for sign-in and payment mail.
		BulkQuota busy = quota(40, 0, 0, 70);
		assertThat(busy.studyRoom()).isEqualTo(10);
		assertThat(busy.remaining()).isZero();
		assertThat(quota(0, 0, 0, 95).studyRoom()).isZero();
	}

	@Test
	void givenATinyCap_thenTheReserveIsAtMostHalf() {
		assertThat(new BulkQuota(0, 0, 0, 10, 15, 100).remaining()).isEqualTo(5);
	}

}
