package com.vinhnq.api.course.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.pro.domain.PaidMax;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class CourseAccessTest {

	private static final Instant NOW = Instant.parse("2027-01-10T00:00:00Z");

	private static final List<String> INCLUDED = List.of("MAX_3M", "MAX_12M");

	private static PaidMax max(String plan, int fromDay, int toDay) {
		return new PaidMax(plan, NOW.plus(Duration.ofDays(fromDay)), NOW.plus(Duration.ofDays(toDay)));
	}

	private static CourseAccess of(PaidMax... periods) {
		return CourseAccess.of(false, false, List.of(periods), INCLUDED, NOW);
	}

	@Test
	void givenBackToBackPeriods_thenOpenUntilTheLastOne() {
		assertThat(of(max("MAX_3M", -10, 80), max("MAX_12M", 80, 445)).maxUntil()).isEqualTo(NOW.plus(Duration.ofDays(445)));
	}

	@Test
	void givenAOneMonthPeriodBetween_thenOnlyTheFirstCounts() {
		CourseAccess access = of(max("MAX_3M", -10, 80), max("MAX_1M", 80, 110), max("MAX_3M", 110, 200));
		assertThat(access.maxUntil()).isEqualTo(NOW.plus(Duration.ofDays(80)));
	}

	@Test
	void givenTheExactEnd_thenClosed_andTheExactStart_thenOpen() {
		assertThat(of(max("MAX_3M", -90, 0)).full()).isFalse();
		assertThat(of(max("MAX_3M", 0, 90)).full()).isTrue();
	}

	@Test
	void givenOnlyALaterPeriod_thenSaysWhenItOpens() {
		CourseAccess access = of(max("MAX_1M", -5, 25), max("MAX_3M", 25, 115));
		assertThat(access.full()).isFalse();
		assertThat(access.maxFrom()).isEqualTo(NOW.plus(Duration.ofDays(25)));
	}

}
