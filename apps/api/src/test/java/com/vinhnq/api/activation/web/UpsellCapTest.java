package com.vinhnq.api.activation.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.activation.application.UpsellService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Upsell cap (V50): no proactive upsell in a member's first 3 days unless they opened Pro content, then one surface per
 * member and Vietnam day (server-side, so every device agrees); locks on opened Pro content always render. upsell_shown
 * counts only what renders.
 */
class UpsellCapTest extends IntegrationTestSupport {

	@Autowired
	UpsellService upsells;

	private ResultActions ask(AppUser user, String surface, boolean proactive) throws Exception {
		return mvc.perform(post("/api/upsell").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"surface\":\"" + surface + "\",\"proactive\":" + proactive + "}"));
	}

	private List<String> shown(AppUser user) {
		return jdbc.queryForList("select detail from funnel_event where user_id = ? and event = 'upsell_shown' order by detail",
				String.class, user.id());
	}

	private AppUser memberSince(Duration ago) {
		AppUser user = existingUser();
		jdbc.update("update app_user set created_at = ? where id = ?", java.sql.Timestamp.from(Instant.now().minus(ago)),
				user.id());
		return user;
	}

	@Test
	void givenNewMember_whenProactiveUpsell_thenNotAllowed_andNotCounted() throws Exception {
		AppUser member = memberSince(Duration.ofHours(30));
		ask(member, "offer_card", true).andExpect(status().isOk()).andExpect(jsonPath("$.allowed").value(false));
		ask(member, "banner", true).andExpect(jsonPath("$.allowed").value(false));
		assertThat(shown(member)).isEmpty();
	}

	@Test
	void givenNewMemberOpeningProContent_thenLockAlwaysShows_andQuietPeriodEnds() throws Exception {
		AppUser member = memberSince(Duration.ofHours(2));
		ask(member, "question", false).andExpect(jsonPath("$.allowed").value(true));
		ask(member, "question", false).andExpect(jsonPath("$.allowed").value(true));
		assertThat(shown(member)).containsExactly("question");
		// They reached for Pro themselves: one proactive upsell a day from now on.
		ask(member, "offer_card", true).andExpect(jsonPath("$.allowed").value(true));
		ask(member, "review", true).andExpect(jsonPath("$.allowed").value(false));
		assertThat(shown(member)).containsExactly("offer_card", "question");
	}

	@Test
	void givenMemberPastTheQuietPeriod_thenOneSurfacePerDay_sameSurfaceRepeats_andNextDayAnother() {
		AppUser member = memberSince(Duration.ofDays(4));
		Instant now = Instant.now();
		assertThat(upsells.claim(member.id(), "banner", true, now)).isTrue();
		assertThat(upsells.claim(member.id(), "banner", true, now.plusSeconds(60))).isTrue();
		assertThat(upsells.claim(member.id(), "offer_card", true, now.plusSeconds(120))).isFalse();
		// Hard locks are not capped.
		assertThat(upsells.claim(member.id(), "runner", false, now.plusSeconds(180))).isTrue();

		Instant tomorrow = now.plus(Duration.ofDays(1));
		assertThat(upsells.claim(member.id(), "offer_card", true, tomorrow)).isTrue();
		assertThat(upsells.claim(member.id(), "banner", true, tomorrow)).isFalse();
		assertThat(jdbc.queryForObject("select count(*) from upsell_day where user_id = ?", Integer.class, member.id()))
			.isEqualTo(2);
	}

	@Test
	void givenProTrialUsed_thenQuietPeriodEnds() {
		AppUser member = memberSince(Duration.ofHours(5));
		assertThat(upsells.claim(member.id(), "offer_card", true)).isFalse();
		upsells.proOpened(member.id());
		assertThat(upsells.claim(member.id(), "offer_card", true)).isTrue();
	}

}
