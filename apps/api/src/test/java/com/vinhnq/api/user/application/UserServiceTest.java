package com.vinhnq.api.user.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.GoogleProfile;
import com.vinhnq.api.user.domain.UserNotFoundException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class UserServiceTest extends IntegrationTestSupport {

	@Test
	void givenNewGoogleSub_whenUpsert_thenCreatesUser() {
		String sub = UUID.randomUUID().toString();

		AppUser user = users.upsert(new GoogleProfile(sub, "a@example.com", "A", "https://example.com/a.png", true));

		assertThat(user.id()).isPositive();
		assertThat(user.googleSub()).isEqualTo(sub);
		assertThat(user.email()).isEqualTo("a@example.com");
		assertThat(user.createdAt()).isNotNull();
		assertThat(user.lastLoginAt()).isNotNull();
	}

	@Test
	void givenExistingGoogleSub_whenUpsertAgain_thenUpdatesProfileKeepsIdAndCreatedAt() {
		String sub = UUID.randomUUID().toString();
		AppUser first = users.upsert(new GoogleProfile(sub, "old@example.com", "Old", null, true));

		AppUser second = users.upsert(new GoogleProfile(sub, "new@example.com", "New", "https://example.com/n.png", true));

		assertThat(second.id()).isEqualTo(first.id());
		assertThat(second.createdAt()).isEqualTo(first.createdAt());
		assertThat(second.email()).isEqualTo("new@example.com");
		assertThat(second.name()).isEqualTo("New");
		assertThat(second.avatarUrl()).isEqualTo("https://example.com/n.png");
		assertThat(second.lastLoginAt()).isAfterOrEqualTo(first.lastLoginAt());
	}

	@Test
	void givenUnknownSub_whenRequireBySub_thenUserNotFound() {
		assertThatThrownBy(() -> users.requireBySub("unknown")).isInstanceOf(UserNotFoundException.class);
	}

}
