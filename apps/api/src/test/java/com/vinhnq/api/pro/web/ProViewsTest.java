package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.pro.application.ProNotices;
import com.vinhnq.api.pro.application.ViewService;
import com.vinhnq.api.pro.domain.ViewOutcome;
import com.vinhnq.api.pro.domain.ViewRequest;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** The proxy's view counter: daily limit (5 in tests), idempotency per day, alerts. */
class ProViewsTest extends ProSupport {

	@Autowired
	ViewService views;

	@Autowired
	ProNotices notices;

	private ResultActions view(AppUser user, String question, String country, String sessionId) throws Exception {
		return mvc.perform(post("/api/internal/pro/views").header("X-Content-Token", TOKEN)
			.with(signedInAs(user))
			.cookie(new jakarta.servlet.http.Cookie("SESSION", sessionId))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"" + question + "\",\"ip\":\"203.0.113.9\",\"country\":" + json(country)
					+ ",\"userAgent\":\"Mozilla/5.0\"}"));
	}

	@Test
	void givenNoTokenOrNoSession_thenRefused_andMemberIsProRequired() throws Exception {
		AppUser member = existingUser();
		mvc.perform(post("/api/internal/pro/views").with(signedInAs(member)).contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"jvm/gc\"}")).andExpect(status().isForbidden());
		mvc.perform(post("/api/internal/pro/views").header("X-Content-Token", TOKEN).contentType(MediaType.APPLICATION_JSON)
			.content("{\"question\":\"jvm/gc\"}")).andExpect(status().isUnauthorized());
		// A member without Pro whose trial of the day is used up (ProTrialTest covers the trial itself).
		jdbc.update("""
				insert into pro_trial_use (user_id, day, kind, item)
				select ?, (now() at time zone 'Asia/Ho_Chi_Minh')::date, 'ANSWER', 'jvm/used-' || n from generate_series(1, 3) n
				""", member.id());
		view(member, "jvm/gc", "VN", "s1").andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("pro_required"));
		view(proUser(), "../etc", "VN", "s1").andExpect(status().isBadRequest());
	}

	@Test
	void givenAdmin_thenBypassWithoutRecording() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		view(admin, "jvm/gc", "VN", "s1").andExpect(status().isOk()).andExpect(jsonPath("$.bypass").value(true));
		assertThat(jdbc.queryForObject("select count(*) from question_view where user_id = ?", Integer.class, admin.id()))
			.isZero();
	}

	@Test
	void givenPro_whenSameQuestionTwiceToday_thenCountedOnce_andSixthDistinctIsBlockedUntilMidnight() throws Exception {
		AppUser pro = proUser();
		view(pro, "jvm/q1", "VN", "s1").andExpect(status().isOk()).andExpect(jsonPath("$.count").value(1))
			.andExpect(jsonPath("$.limit").value(5));
		view(pro, "jvm/q1", "VN", "s1").andExpect(jsonPath("$.count").value(1));
		assertThat(jdbc.queryForObject("select hits from question_view where user_id = ?", Integer.class, pro.id())).isEqualTo(2);
		for (int i = 2; i <= 5; i++) {
			jdbc.update("update question_view set first_at = first_at - interval '10 minutes' where user_id = ?", pro.id());
			view(pro, "jvm/q" + i, "VN", "s1").andExpect(status().isOk()).andExpect(jsonPath("$.count").value(i));
		}
		String reset = read(view(pro, "jvm/q6", "VN", "s1").andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("daily_limit"))
			.andExpect(header().exists("Retry-After")), "$.resetAt");
		assertThat(Instant.parse(reset)).isAfter(Instant.now());
		// Already-read questions stay open the same day.
		view(pro, "jvm/q3", "VN", "s1").andExpect(status().isOk());
		assertThat(jdbc.queryForList("select kind from pro_alert where user_id = ?", String.class, pro.id()))
			.containsExactly("LIMIT_HIT");
		view(pro, "jvm/q7", "VN", "s1").andExpect(status().isTooManyRequests());
		assertThat(jdbc.queryForObject("select count(*) from pro_alert where user_id = ?", Integer.class, pro.id())).isEqualTo(1);
	}

	@Test
	void givenParallelRequestsForDistinctQuestions_thenExactlyTheLimitIsAllowed() throws Exception {
		AppUser pro = proUser();
		ExecutorService pool = Executors.newFixedThreadPool(8);
		try {
			List<Callable<ViewOutcome>> calls = new ArrayList<>();
			for (int i = 0; i < 16; i++) {
				String q = "concurrency/q" + i;
				calls.add(() -> views.record(pro.id(), Set.of(), "sess", new ViewRequest(q, "203.0.113.1", "VN", "ua")));
			}
			int allowed = 0;
			for (Future<ViewOutcome> f : pool.invokeAll(calls)) {
				if (f.get().allowed()) {
					allowed++;
				}
			}
			assertThat(allowed).isEqualTo(5);
		}
		finally {
			pool.shutdownNow();
		}
		assertThat(jdbc.queryForObject("select count(distinct question) from question_view where user_id = ?",
				Integer.class, pro.id())).isEqualTo(5);
	}

	@Test
	void givenManyCountriesSessionsOrABurst_thenOneAlertOfEachKindPerDay_andDigestMailsAdmins() throws Exception {
		AppUser pro = proUser();
		view(pro, "a/q1", "VN", "s1").andExpect(status().isOk());
		view(pro, "a/q1", "SG", "s2").andExpect(status().isOk());
		view(pro, "a/q2", "US", "s3").andExpect(status().isOk());
		view(pro, "a/q3", "VN", "s3").andExpect(status().isOk());
		view(pro, "a/q4", "VN", "s3").andExpect(status().isOk());
		assertThat(jdbc.queryForList("select kind from pro_alert where user_id = ? order by kind", String.class, pro.id()))
			.containsExactly("BURST", "MULTI_COUNTRY", "MULTI_SESSION");

		AppUser admin = admin();
		getAs(admin, "/api/admin/pro/alerts").andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.user.id == " + pro.id() + ")].kind").isNotEmpty());
		getAs(admin, "/api/admin/pro/users/" + pro.id() + "/views").andExpect(status().isOk())
			.andExpect(jsonPath("$.user.email").value(pro.email()))
			.andExpect(jsonPath("$.items.length()").value(5))
			.andExpect(jsonPath("$.items[0].ipHash").value(org.hamcrest.Matchers.hasLength(8)));

		long alertId = jdbc.queryForObject("select id from pro_alert where user_id = ? and kind = 'BURST'", Long.class, pro.id());
		postJson(admin, "/api/admin/pro/alerts/" + alertId + "/ack", "").andExpect(status().isNoContent());
		assertThat(auditRows("pro.alert.ack", "pro_alert:" + alertId)).isEqualTo(1);

		int before = mailbox.sentTo("contact@steelreed.com").size();
		assertThat(notices.sendDigest()).isTrue();
		deliverMail();
		assertThat(mailbox.sentTo("contact@steelreed.com")).hasSize(before + 1);
		assertThat(mailbox.sentTo("contact@steelreed.com").getLast().text()).contains(pro.email());
		assertThat(notices.sendDigest()).isFalse();
	}

	@Test
	void givenOldViews_whenPurging_thenRowsBeyondRetentionGo() {
		AppUser pro = proUser();
		jdbc.update("insert into question_view (user_id, day, question, session_hash) values (?, current_date - 120, 'x/y', ?)",
				pro.id(), "0".repeat(64));
		views.purgeOld();
		assertThat(jdbc.queryForObject("select count(*) from question_view where user_id = ?", Integer.class, pro.id())).isZero();
	}

}
