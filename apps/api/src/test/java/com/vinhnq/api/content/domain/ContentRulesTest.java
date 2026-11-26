package com.vinhnq.api.content.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class ContentRulesTest {

	private static final Instant NOW = Instant.parse("2026-11-26T00:00:00Z");

	@Test
	void givenFuturePublishTime_whenResolving_thenHiddenUntilThen() {
		Instant later = NOW.plusSeconds(60);
		assertThat(ContentRules.effective(Visibility.PUBLISHED, later, NOW)).isEqualTo(Visibility.HIDDEN);
		assertThat(ContentRules.effective(Visibility.MEMBERS, later, NOW)).isEqualTo(Visibility.HIDDEN);
		assertThat(ContentRules.effective(Visibility.MEMBERS, later, later)).isEqualTo(Visibility.MEMBERS);
		assertThat(ContentRules.effective(null, null, NOW)).isEqualTo(Visibility.PUBLISHED);
	}

	@Test
	void givenTooManyOrDuplicateItems_whenBuildingChange_thenDuplicatesCollapseAndLimitHolds() {
		ContentKey key = new ContentKey(ContentType.POST, "a");
		StatusChange change = new StatusChange(List.of(key, key), null, Field.set(Visibility.HIDDEN), null, null);
		assertThat(change.items()).hasSize(1);
		assertThat(change.lang()).isEqualTo("*");
		List<ContentKey> many = java.util.stream.IntStream.range(0, StatusChange.MAX_ITEMS + 1)
			.mapToObj(i -> new ContentKey(ContentType.POST, "p" + i))
			.toList();
		assertThatThrownBy(() -> new StatusChange(many, "*", Field.set(Visibility.HIDDEN), null, null))
			.isInstanceOf(InvalidInputException.class);
		assertThatThrownBy(() -> new StatusChange(List.of(key), "fr", Field.set(Visibility.HIDDEN), null, null))
			.isInstanceOf(InvalidInputException.class);
	}

	@Test
	void givenCursor_whenEncodedAndDecoded_thenRoundTripsAndGarbageIsRejected() {
		ContentCursor cursor = ContentCursor.after(ContentSort.TITLE, Instant.EPOCH, "bài á", new ContentKey(ContentType.QUESTION, "q-1"));
		assertThat(ContentCursor.decode(cursor.encode())).isEqualTo(cursor);
		assertThatThrownBy(() -> ContentCursor.decode("not-a-cursor")).isInstanceOf(InvalidInputException.class);
	}

}
