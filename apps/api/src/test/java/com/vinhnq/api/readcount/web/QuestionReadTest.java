package com.vinhnq.api.readcount.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.readcount.application.QuestionReadService;
import com.vinhnq.api.readcount.application.QuestionReadService.Outcome;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Date;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/**
 * Given interview questions in the catalog, When a signed-in member's question page sends the read beacon, Then the
 * read is stored once per member, question and Vietnam day; guests, bots, unknown questions and a member past the
 * daily cap add nothing; reads never touch question_view (the Pro daily limit), and old days are purged.
 */
class QuestionReadTest extends IntegrationTestSupport {

	static final String BROWSER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

	static final Instant NOON = Instant.parse("2026-12-06T05:00:00Z"); // 12:00 in Vietnam

	@Autowired
	QuestionReadService reads;

	@BeforeEach
	void catalog() {
		jdbc.update("delete from content_item where content_type = 'question' and slug in ('qr-free', 'qr-pro')");
		for (String slug : new String[] { "qr-free", "qr-pro" }) {
			jdbc.update("""
					insert into content_item (content_type, slug, title_vi, group_key, group_label, sort_date, sort_title)
					values ('question', ?, 'Câu', 'qr-topic', 'Q', now(), 'câu')
					""", slug);
		}
	}

	private int rows(long userId) {
		return jdbc.queryForObject("select count(*) from question_read where user_id = ?", Integer.class, userId);
	}

	private void beacon(AppUser user, String body, String userAgent) throws Exception {
		var request = post(QuestionReadController.PATH).contentType(MediaType.APPLICATION_JSON)
			.content(body)
			.header("User-Agent", userAgent)
			.with(xsrf());
		mvc.perform(user == null ? request : request.with(signedInAs(user))).andExpect(
				user == null ? status().isUnauthorized() : status().isNoContent());
	}

	@Test
	void givenMember_whenSameQuestionReadTwiceSameDay_thenStoredOnce_andNextDayAgain() throws Exception {
		AppUser member = existingUser();
		beacon(member, "{\"question\":\"qr-topic/qr-free\"}", BROWSER);
		beacon(member, "{\"question\":\"qr-topic/qr-free\"}", BROWSER);
		assertThat(rows(member.id())).isEqualTo(1);

		assertThat(reads.record(member.id(), "qr-topic/qr-pro", BROWSER, NOON)).isEqualTo(Outcome.RECORDED);
		assertThat(reads.record(member.id(), "qr-topic/qr-pro", BROWSER, NOON.plusSeconds(3600)))
			.isEqualTo(Outcome.ALREADY_RECORDED);
		assertThat(reads.record(member.id(), "qr-topic/qr-pro", BROWSER, NOON.plus(Duration.ofDays(1))))
			.isEqualTo(Outcome.RECORDED);
		assertThat(rows(member.id())).isEqualTo(3);
		// A read is not a Pro view: the Pro daily limit and sharing signals are untouched.
		assertThat(jdbc.queryForObject("select count(*) from question_view where user_id = ?", Integer.class,
				member.id())).isZero();
	}

	@Test
	void givenUnknownOrMalformedQuestion_orBot_thenIgnored() throws Exception {
		AppUser member = existingUser();
		beacon(member, "{\"question\":\"qr-topic/no-such-question\"}", BROWSER);
		beacon(member, "{\"question\":\"other-topic/qr-free\"}", BROWSER);
		beacon(member, "{\"question\":\"qr-free\"}", BROWSER);
		beacon(member, "{\"question\":\"../etc/passwd\"}", BROWSER);
		beacon(member, "{}", BROWSER);
		beacon(member, "{\"question\":\"qr-topic/qr-free\"}", "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0");
		beacon(member, "{\"question\":\"qr-topic/qr-free\"}", "curl/8.4.0");
		assertThat(rows(member.id())).isZero();
		assertThat(reads.record(member.id(), "qr-topic/nope", BROWSER, NOON)).isEqualTo(Outcome.UNKNOWN_QUESTION);
		assertThat(reads.record(member.id(), "qr-topic/qr-free", "", NOON)).isEqualTo(Outcome.BOT);
	}

	@Test
	void givenGuest_whenBeacon_then401AndNothingStored() throws Exception {
		beacon(null, "{\"question\":\"qr-topic/qr-free\"}", BROWSER);
		assertThat(jdbc.queryForObject("select count(*) from question_read where question = 'qr-topic/qr-free'",
				Integer.class)).isZero();
	}

	@Test
	void givenMemberAtTheDailyCap_thenFurtherQuestionsDropped_untilTomorrow() {
		AppUser member = existingUser();
		LocalDate day = LocalDate.of(2026, 12, 6);
		jdbc.update("""
				insert into question_read (user_id, day, question, first_at)
				select ?, ?, 'cap/q' || n, now() from generate_series(1, 300) n
				""", member.id(), Date.valueOf(day));
		assertThat(reads.record(member.id(), "qr-topic/qr-free", BROWSER, NOON)).isEqualTo(Outcome.DAILY_CAP);
		assertThat(reads.record(member.id(), "qr-topic/qr-free", BROWSER, NOON.plus(Duration.ofDays(1))))
			.isEqualTo(Outcome.RECORDED);
	}

	@Test
	void givenRowsOlderThanRetention_whenPurged_thenOnlyRecentDaysKept() {
		AppUser member = existingUser();
		Instant now = Instant.parse("2026-12-07T05:00:00Z");
		reads.record(member.id(), "qr-topic/qr-free", BROWSER, now.minus(Duration.ofDays(91)));
		reads.record(member.id(), "qr-topic/qr-pro", BROWSER, now.minus(Duration.ofDays(89)));
		assertThat(reads.purgeOld(now)).isGreaterThanOrEqualTo(1);
		assertThat(jdbc.queryForList("select question from question_read where user_id = ?", String.class, member.id()))
			.containsExactly("qr-topic/qr-pro");
	}

}
