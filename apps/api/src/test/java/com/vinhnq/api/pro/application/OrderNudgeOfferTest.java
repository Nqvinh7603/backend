package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** The 39k line of the "Nhắc đơn" mail: PRO_3M only, through 23:59:59 12/12/2026 Vietnam time. */
class OrderNudgeOfferTest {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	@Test
	void givenPro3m_thenShownThroughTheEndOf12December_vietnamTime() {
		assertThat(OrderNudges.offerLine("PRO_3M", Instant.parse("2026-12-10T03:00:00Z"), VN)).isTrue();
		// 23:59:59 on 12/12 in Vietnam (16:59:59Z).
		assertThat(OrderNudges.offerLine("PRO_3M", Instant.parse("2026-12-12T16:59:59Z"), VN)).isTrue();
		// 00:00 on 13/12 in Vietnam, still 12/12 in UTC.
		assertThat(OrderNudges.offerLine("PRO_3M", Instant.parse("2026-12-12T17:00:00Z"), VN)).isFalse();
		assertThat(OrderNudges.offerLine("PRO_3M", Instant.parse("2027-01-05T03:00:00Z"), VN)).isFalse();
	}

	@Test
	void givenAnotherPlan_thenNeverShown() {
		for (String plan : new String[] { "PRO_1M", "PRO_12M", "MAX_3M", "PRO_7D" }) {
			assertThat(OrderNudges.offerLine(plan, Instant.parse("2026-12-10T03:00:00Z"), VN)).as(plan).isFalse();
		}
	}

}
