package com.vinhnq.api.newsletter.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.content.domain.FreeQuestion;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Day-1 / Day-3 "3 câu hôm nay" mail against real Postgres: consent, skip-if-studied, one per member and mail,
 * questions for the member's level without cards they already learned, the unsubscribe link, the daily window.
 */
class StarterMailTest extends IntegrationTestSupport {

	@Autowired
	StarterMailService starter;

	@Autowired
	MailAutomations automations;

	/** 12:00 Vietnam time today: inside the default 11:30–20:00 window. */
	private final Instant now = at(LocalTime.NOON);

	/** Three free Middle questions in three topics, sorted before anything other tests add. */
	private final String tag = "0000" + UUID.randomUUID().toString().substring(0, 8);

	private final List<String> mid = List.of(tag + "-a", tag + "-b", tag + "-c");

	@BeforeEach
	void isolate() {
		awaitEvents();
		// Members left over from other tests already "got" both mails long ago: each test sees only its own members,
		// and nothing counts against today's cap.
		jdbc.update("update starter_mail_sent set sent_at = '2000-01-01'");
		jdbc.update("update reengage_mail set sent_at = '2000-01-01'");
		jdbc.update("update review_reminder_sent set sent_at = '2000-01-01'");
		jdbc.update("update weekly_digest_sent set sent_at = '2000-01-01'");
		jdbc.update("""
				insert into starter_mail_sent (user_id, mail, day, level, sent_at)
				select id, m, '2000-01-01', 'junior', '2000-01-01' from app_user cross join (values (1), (3)) v(m)
				on conflict do nothing
				""");
		// Questions of earlier runs sort first too: drop them so the picks are this test's.
		jdbc.update("delete from content_item where content_type = 'question' and slug like '0000%'");
		question(tag + "-j", "topic-" + tag + "-j", "junior");
		for (int i = 0; i < mid.size(); i++) {
			question(mid.get(i), "topic-" + tag + "-" + i, "mid");
		}
		question(tag + "-d", "topic-" + tag + "-0", "mid");
	}

	@Test
	void givenConsentedMemberOnDayOne_whenRun_thenOneMailWithThreeLinksForTheirLevel_andRerunSendsNothing() {
		AppUser member = newMember("vi", 1, "middle");

		assertThat(starter.run(now)).isEqualTo(1);
		assertThat(starter.run(now.plus(Duration.ofMinutes(10)))).isZero();

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo("3 câu hôm nay cho level Middle");
		for (String slug : mid) {
			assertThat(mail.html()).contains("/interview/topic-" + tag + "-" + mid.indexOf(slug) + "/" + slug
					+ "/?ref=email-day1");
		}
		assertThat(mail.html()).contains("/unsubscribe/?token=v1.");
		assertThat(mail.listUnsubscribe()).startsWith("<http://localhost:3000/api/newsletter/unsubscribe?token=v1.");
		assertThat(jdbc.queryForList("select event || ':' || detail from funnel_event where user_id = ? and event = 'starter_mail_sent'",
				String.class, member.id()))
			.containsExactly("starter_mail_sent:day1");
		// No offer in it: the monthly marketing cap is untouched.
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				member.id()))
			.isZero();
	}

	@Test
	void givenNoConsentOptedOutOrStudiedToday_whenRun_thenOnlyTheConsentedIdleMemberIsMailed() {
		AppUser yes = newMember("vi", 1, "middle");
		AppUser neverAsked = existingUser();
		jdbc.update("update app_user set created_at = created_at - interval '1 day' where id = ?", neverAsked.id());
		AppUser optedOut = newMember("vi", 1, "middle");
		users.setMarketingConsent(optedOut, false, null);
		AppUser studied = newMember("vi", 1, "middle");
		jdbc.update("insert into question_read (user_id, day, question) values (?, ?, 'java-core/x')", studied.id(),
				Date.valueOf(today()));
		AppUser challenge = newMember("vi", 1, "middle");
		jdbc.update("""
				insert into daily_challenge_done (user_id, day, kind, correct, first_correct) values (?, ?, 'quiz', true, true)
				""", challenge.id(), Date.valueOf(today()));
		AppUser today = newMember("vi", 0, "middle");

		assertThat(starter.run(now)).isEqualTo(1);
		assertThat(mailed()).containsExactly(yes.id());
		assertThat(today).isNotNull();
	}

	@Test
	void givenDayThreeMember_whenRun_thenDayThreeMail_withoutCardsAlreadyLearned_inEnglish() {
		AppUser member = newMember("en", 3, "middle");
		jdbc.update("insert into user_progress (user_id, data, version) values (?, ?::jsonb, 1)", member.id(),
				"{\"cards\": {\"kb-" + mid.getFirst() + "\": {\"box\": 2, \"due\": 1}}}");
		// Progress synced yesterday, not today: still idle today.
		jdbc.update("update user_progress set updated_at = now() - interval '2 days' where user_id = ?", member.id());

		assertThat(starter.run(now)).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo("Day 3: 3 more questions for Middle level");
		assertThat(mail.html()).doesNotContain("/" + mid.getFirst() + "/")
			.contains("/en/interview/topic-" + tag + "-1/" + mid.get(1) + "/?ref=email-day3")
			.contains("/en/interview/topic-" + tag + "-0/" + tag + "-d/?ref=email-day3");
		assertThat(jdbc.queryForObject("select mail from starter_mail_sent where user_id = ? and sent_at > '2000-01-02'",
				Integer.class, member.id()))
			.isEqualTo(3);
	}

	@Test
	void givenOutsideTheWindowOrSwitchedOff_whenRun_thenNothing() {
		AppUser member = newMember("vi", 1, null);
		assertThat(starter.run(at(LocalTime.of(9, 0)))).isZero();
		assertThat(starter.run(at(LocalTime.of(20, 0)))).isZero();
		assertThat(starter.run(now, new StarterMailProperties(false, null, null, null))).isZero();
		AppUser owner = existingUser(com.vinhnq.api.rbac.domain.SystemRole.OWNER);
		try {
			automations.setEnabled(owner.id(), MailAutomation.STARTER_PLAN, false);
			assertThat(starter.run(now)).isZero();
		}
		finally {
			automations.setEnabled(owner.id(), MailAutomation.STARTER_PLAN, true);
		}
		assertThat(starter.run(now)).isEqualTo(1);
		assertThat(lastMailTo(member.email()).subject()).isEqualTo("3 câu hôm nay cho level Junior");
	}

	@Test
	void pickPrefersOneQuestionPerTopic_thenSameLevel_thenJunior_skippingLearned() {
		FreeQuestion a1 = new FreeQuestion("a1", "a", "A1", "A1", "senior");
		FreeQuestion a2 = new FreeQuestion("a2", "a", "A2", "A2", "senior");
		FreeQuestion b1 = new FreeQuestion("b1", "b", "B1", "B1", "senior");
		FreeQuestion j1 = new FreeQuestion("j1", "c", "J1", "J1", "junior");
		FreeQuestion m1 = new FreeQuestion("m1", "c", "M1", "M1", "mid");
		List<FreeQuestion> pool = List.of(a1, a2, b1, j1, m1);
		assertThat(StarterMailService.pick(pool, "senior", Set.of())).containsExactly(a1, b1, a2);
		assertThat(StarterMailService.pick(pool, "senior", Set.of("kb-a1", "kb-a2"))).containsExactly(b1, j1);
		assertThat(StarterMailService.pick(pool, "middle", Set.of())).containsExactly(m1, j1);
	}

	// --- helpers --------------------------------------------------------------------------------------------

	private AppUser newMember(String locale, int daysAgo, String level) {
		AppUser user = existingUser();
		users.setMarketingConsent(user, true, ConsentSource.SIGNUP);
		jdbc.update("update app_user set locale = ?, created_at = ? where id = ?", locale,
				Timestamp.from(now.minus(Duration.ofDays(daysAgo))), user.id());
		if (level != null) {
			jdbc.update("insert into onboarding (user_id, level) values (?, ?) on conflict (user_id) do update set level = excluded.level",
					user.id(), level);
		}
		return users.requireById(user.id());
	}

	private void question(String slug, String topic, String level) {
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level)
				values ('question', ?, ?, ?, ?, ?, 'epoch', ?, 'free', ?)""", slug, "Câu " + slug, "Question " + slug,
				topic, topic, slug, level);
	}

	private List<Long> mailed() {
		return jdbc.queryForList("select user_id from starter_mail_sent where sent_at > '2000-01-02' order by user_id",
				Long.class);
	}

	private LocalDate today() {
		return now.atZone(ReengageService.ZONE).toLocalDate();
	}

	private static Instant at(LocalTime time) {
		return ZonedDateTime.now(ReengageService.ZONE).with(time).toInstant();
	}

}
