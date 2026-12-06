package com.vinhnq.api.shared.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;
import java.util.stream.LongStream;
import org.junit.jupiter.api.Test;

/** Pure unit test: the anonymous alias of the public boards. */
class MemberAliasTest {

	private final MemberAlias alias = new MemberAlias("test-secret", "", "");

	@Test
	void givenSameIdAndKey_whenAliasAskedTwiceOrByAnotherInstance_thenSameAlias() {
		assertThat(alias.of(42)).isEqualTo(alias.of(42));
		assertThat(new MemberAlias("test-secret", "", "").of(42)).isEqualTo(alias.of(42));
	}

	@Test
	void givenAnyId_whenAliased_thenSixReadableCharsThatDoNotSpellTheId() {
		for (long id : new long[] { 1, 7, 42, 1234, 99_999, Long.MAX_VALUE }) {
			assertThat(alias.of(id)).hasSize(MemberAlias.LENGTH).matches("[0-9A-HJKMNP-TV-Z]{6}");
		}
		for (long id : new long[] { 1234, 99_999, 123_456 }) {
			assertThat(alias.of(id)).doesNotContain(Long.toString(id));
		}
	}

	@Test
	void givenSequentialIds_whenAliased_thenAliasesLookUnrelatedAndRarelyCollide() {
		Set<String> seen = new HashSet<>();
		LongStream.rangeClosed(1, 5_000).forEach(id -> seen.add(alias.of(id)));
		assertThat(seen).hasSizeGreaterThan(4_990);
		assertThat(alias.of(1)).isNotEqualTo(alias.of(2));
	}

	@Test
	void givenAnotherKey_whenAliased_thenAliasDiffers_soIdsCannotBeGuessedWithoutTheSecret() {
		assertThat(new MemberAlias("other-secret", "", "").of(42)).isNotEqualTo(alias.of(42));
		assertThat(new MemberAlias("", "content-token", "").of(42))
			.isEqualTo(new MemberAlias("", "content-token", "google").of(42));
	}

}
