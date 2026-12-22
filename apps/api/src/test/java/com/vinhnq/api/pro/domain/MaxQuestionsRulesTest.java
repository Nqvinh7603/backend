package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.content.domain.Access;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** The fixed values of the early-buyer rule and who reads each access level, without a database. */
class MaxQuestionsRulesTest {

	@Test
	void cutoffIsMidnightOf22December2026InVietnam() {
		assertThat(MaxQuestions.EARLY_BUYER_CUTOFF).isEqualTo(Instant.parse("2026-12-21T17:00:00Z"));
	}

	/** Rows already revoked in production carry this text; changing it would take the questions from their owners. */
	@Test
	void lifetimeReplacementReasonIsStable() {
		assertThat(MaxQuestions.REPLACED_BY_LIFETIME).isEqualTo("replaced by lifetime Pro");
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
