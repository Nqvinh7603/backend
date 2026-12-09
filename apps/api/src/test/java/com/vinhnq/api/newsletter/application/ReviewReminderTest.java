package com.vinhnq.api.newsletter.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import org.springframework.beans.factory.annotation.Autowired;

/** The evening review reminder: who gets it, once a day, with the unsubscribe link, against real Postgres. */
class ReviewReminderTest extends IntegrationTestSupport {

	@Autowired
	ReviewReminderService reminders;

	@Autowired
	MailAutomations automations;

	/** 19:40 Vietnam time today: inside the default 19:30–21:00 window. */
	private final Instant now = at(LocalTime.of(19, 40));

	@Autowired
	com.vinhnq.api.mail.application.MailService mail;

	/**
	 * Members left over from other tests count as already reminded today, long ago: each test sees only its own
	 * members and starts with nothing counted against the daily cap.
	 */
	@BeforeEach
	void isolate() {
		awaitEvents();
		jdbc.update("update review_reminder_sent set sent_at = '2000-01-01'");
		jdbc.update("""
				insert into review_reminder_sent (user_id, day, due_count, sent_at)
				select id, ?, 1, '2000-01-01' from app_user on conflict do nothing
				""", java.sql.Date.valueOf(today()));
	}

	@Test
	void givenConsentedMemberWithDueCards_whenRun_thenOneMailWithCountMinutesReviewLinkAndUnsubscribe() {
		AppUser member = consented("vi");
		// Three interview cards due (one exactly now), one not due yet, one due vocabulary card (not a question).
		progress(member, """
				{"cards": {"kb-a": {"box": 1, "due": %d}, "kb-b": {"box": 2, "due": %d}, "kb-c": {"box": 1, "due": %d},
				           "kb-later": {"box": 3, "due": %d}, "vocab-x": {"box": 1, "due": 1}}}
				""".formatted(1, now.minus(Duration.ofHours(3)).toEpochMilli(), now.toEpochMilli(),
				now.plus(Duration.ofDays(1)).toEpochMilli()));

		assertThat(reminders.run(now)).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo("Hôm nay có 3 câu đến hạn ôn, khoảng 2 phút");
		assertThat(mail.html()).contains("http://localhost:3000/interview/review/?ref=email-review")
			.contains("Tắt email nhắc ôn và ưu đãi")
			.contains("/unsubscribe/?token=v1.");
		assertThat(mail.text()).contains("Tắt email nhắc ôn và ưu đãi: http://localhost:3000/unsubscribe/?token=v1.");
		assertThat(mail.listUnsubscribe()).startsWith("<http://localhost:3000/api/newsletter/unsubscribe?token=v1.");
		// A reminder is not an offer: it leaves the monthly marketing cap alone.
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				member.id()))
			.isZero();
	}

	@Test
	void givenEnglishMember_whenRun_thenEnglishMailToTheEnglishReviewScreen() {
		AppUser member = consented("en");
		progress(member, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}");

		reminders.run(now);

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo("1 question due for review today, about 1 min");
		assertThat(mail.html()).contains("http://localhost:3000/en/interview/review/?ref=email-review")
			.contains("/en/unsubscribe/?token=");
	}

	@Test
	void givenMembersWithoutConsentOptedOutOrNothingDue_whenRun_thenOnlyConsentedDueMembersAreMailed() {
		String due = "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}";
		AppUser yes = consented("vi");
		progress(yes, due);
		AppUser neverAsked = existingUser();
		progress(neverAsked, due);
		AppUser optedOut = consented("vi");
		users.setMarketingConsent(optedOut, false, null);
		progress(optedOut, due);
		AppUser nothingDue = consented("vi");
		progress(nothingDue, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": %d}}}"
			.formatted(now.plus(Duration.ofHours(5)).toEpochMilli()));
		AppUser noProgress = consented("vi");
		AppUser oddData = consented("vi");
		progress(oddData, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": \"soon\"}}}");

		assertThat(reminders.run(now)).isEqualTo(1);

		assertThat(remindedToday()).containsExactly(yes.id());
		assertThat(noProgress).isNotNull();
	}

	@Test
	void givenReminderSentToday_whenRunAgainTodayOrOutsideTheWindow_thenNoSecondMail_andTomorrowAgain() {
		AppUser member = consented("vi");
		progress(member, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}");

		assertThat(reminders.run(now)).isEqualTo(1);
		assertThat(reminders.run(now.plus(Duration.ofMinutes(10)))).isZero();
		assertThat(reminders.run(at(LocalTime.of(19, 0)))).isZero(); // before the window
		assertThat(reminders.run(at(LocalTime.of(21, 0)))).isZero(); // window end is exclusive
		deliverMail();
		assertThat(mailbox.sentTo(member.email())).hasSize(1);

		assertThat(reminders.run(now.plus(Duration.ofDays(1)))).isGreaterThanOrEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from review_reminder_sent where user_id = ?", Integer.class,
				member.id()))
			.isEqualTo(2);
	}

	@Test
	void givenMoreMembersThanAPage_whenRun_thenKeysetPagesReachEveryone_andDisabledSendsNothing() {
		List<AppUser> members = List.of(consented("vi"), consented("vi"), consented("en"), consented("vi"),
				consented("en"));
		members.forEach(m -> progress(m, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}"));

		assertThat(reminders.run(now, new ReviewReminderProperties(false, null, null, 2))).isZero();
		assertThat(reminders.run(now, new ReviewReminderProperties(true, null, null, 2))).isEqualTo(5);
		assertThat(remindedToday()).containsExactlyInAnyOrderElementsOf(members.stream().map(AppUser::id).toList());
	}

	@Test
	void givenAdminSwitchedTheReminderOff_whenRun_thenNothingIsQueued_andOnAgainSends() {
		AppUser member = consented("vi");
		progress(member, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}");
		AppUser owner = existingUser(com.vinhnq.api.rbac.domain.SystemRole.OWNER);
		try {
			automations.setEnabled(owner.id(), MailAutomation.REVIEW_REMINDER, false);
			assertThat(reminders.run(now)).isZero();
			assertThat(remindedToday()).doesNotContain(member.id());
		}
		finally {
			automations.setEnabled(owner.id(), MailAutomation.REVIEW_REMINDER, true);
		}
		assertThat(reminders.run(now)).isEqualTo(1);
	}

	@Test
	void givenDailyCapNearlyUsed_whenRun_thenOnlyWhatFitsIsSent() {
		for (int i = 0; i < 3; i++) {
			progress(consented("vi"), "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}");
		}
		// Leave room under the daily cap for exactly two reminders: what newsletter, re-engagement and weekly digests
		// (sent by other tests in the same database) left, minus reminders "sent" in the last day (future days of one
		// filler member, so no real member is touched).
		java.sql.Timestamp dayAgo = java.sql.Timestamp.from(now.minus(Duration.ofDays(1)));
		long reengage = jdbc.queryForObject("select count(*) from reengage_mail where sent_at > ?", Long.class, dayAgo);
		long digests = jdbc.queryForObject("select count(*) from weekly_digest_sent where sent_at > ?", Long.class,
				dayAgo);
		long starters = jdbc.queryForObject("select count(*) from starter_mail_sent where sent_at > ?", Long.class,
				dayAgo);
		long fill = mail.bulkQuota().remaining() - reengage - digests - starters - 2;
		AppUser filler = existingUser();
		jdbc.update("""
				insert into review_reminder_sent (user_id, day, due_count, sent_at)
				select ?, ?::date + g, 1, now() from generate_series(1, ?) g
				""", filler.id(), java.sql.Date.valueOf(today()), (int) fill);

		assertThat(reminders.run(now)).isEqualTo(2);
	}

	@Test
	void minutesRoundUpAtTwoCardsAMinute() {
		assertThat(ReviewReminderService.minutes(1)).isEqualTo(1);
		assertThat(ReviewReminderService.minutes(3)).isEqualTo(2);
		assertThat(ReviewReminderService.minutes(20)).isEqualTo(10);
	}

	private AppUser consented(String locale) {
		AppUser user = existingUser();
		users.setMarketingConsent(user, true, ConsentSource.PROMPT);
		jdbc.update("update app_user set locale = ? where id = ?", locale, user.id());
		return users.requireById(user.id());
	}

	private void progress(AppUser user, String json) {
		jdbc.update("insert into user_progress (user_id, data, version) values (?, ?::jsonb, 1) on conflict (user_id) "
				+ "do update set data = excluded.data", user.id(), json);
	}

	private List<Long> remindedToday() {
		return jdbc.queryForList("select user_id from review_reminder_sent where day = ? and sent_at > '2000-01-02'",
				Long.class, java.sql.Date.valueOf(today()));
	}

	private java.time.LocalDate today() {
		return now.atZone(ReengageService.ZONE).toLocalDate();
	}

	private static Instant at(LocalTime time) {
		return ZonedDateTime.now(ReengageService.ZONE).with(time).toInstant();
	}

}
