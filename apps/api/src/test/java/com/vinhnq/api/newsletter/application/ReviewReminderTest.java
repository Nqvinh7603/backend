package com.vinhnq.api.newsletter.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.shared.domain.VnDay;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import org.springframework.beans.factory.annotation.Autowired;

/** The evening review reminder: who gets it, once a day, with the unsubscribe link, against real Postgres. */
class ReviewReminderTest extends IntegrationTestSupport {

	private static final String DUE = "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}";

	@Autowired
	ReviewReminderService reminders;

	@Autowired
	MailAutomations automations;

	/** 19:40 Vietnam time today: inside the default 19:30–21:00 window. */
	private final Instant now = at(LocalTime.of(19, 40));

	@Autowired
	com.vinhnq.api.mail.application.MailService mail;

	/**
	 * Members left over from other tests last studied long ago: each test sees only its own
	 * members and starts with nothing counted against the daily cap.
	 */
	@BeforeEach
	void isolate() {
		awaitEvents();
		jdbc.update("update review_reminder_sent set sent_at = '2000-01-01', day = day - 1000 where day > '2020-01-01'");
		jdbc.update("update member_mail_day set claimed_at = '2000-01-01'");
		// Campaign mail of other tests counts against the same daily bulk cap.
		jdbc.update("update mail_outbox set sent_at = '2000-01-01' where campaign_id is not null and status = 'SENT'");
		jdbc.update("update user_progress set updated_at = '2000-01-01'");
	}

	@Test
	void givenMemberWithDueCards_whenRun_thenOneMailWithCountMinutesReviewLinkAndUnsubscribe() {
		AppUser member = learner("vi");
		// Three interview cards due (one later today), one not due yet, one due vocabulary card (not a question).
		progress(member, """
				{"cards": {"kb-a": {"box": 1, "due": %d}, "kb-b": {"box": 2, "due": %d}, "kb-c": {"box": 1, "due": %d},
				           "kb-later": {"box": 3, "due": %d}, "vocab-x": {"box": 1, "due": 1}}}
				""".formatted(1, now.minus(Duration.ofHours(3)).toEpochMilli(),
				tomorrow().minusSeconds(1).toEpochMilli(),
				now.plus(Duration.ofDays(1)).toEpochMilli()));

		assertThat(reminders.run(now)).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo("Hôm nay có 3 câu đến hạn ôn, khoảng 2 phút");
		assertThat(mail.html()).contains("http://localhost:3000/interview/review/?ref=email-review")
			.contains("Tắt email nhắc ôn, bài mới và ưu đãi")
			.contains("/unsubscribe/?token=v1.");
		assertThat(mail.text()).contains("Tắt email nhắc ôn, bài mới và ưu đãi: http://localhost:3000/unsubscribe/?token=v1.");
		assertThat(mail.listUnsubscribe()).startsWith("<http://localhost:3000/api/newsletter/unsubscribe?token=v1.");
		// A reminder is not an offer: it leaves the monthly marketing cap alone.
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				member.id()))
			.isZero();
	}

	@Test
	void givenEnglishMember_whenRun_thenEnglishMailToTheEnglishReviewScreen() {
		AppUser member = learner("en");
		progress(member, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": 1}}}");

		reminders.run(now);

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo("1 question due for review today, about 1 min");
		assertThat(mail.html()).contains("http://localhost:3000/en/interview/review/?ref=email-review")
			.contains("/en/unsubscribe/?token=");
	}

	@Test
	void givenMembersWithoutAnyConsent_whenRun_thenEveryoneWithDueCardsButTheOptedOutIsMailed() {
		AppUser neverAsked = learner("vi");
		progress(neverAsked, DUE);
		AppUser optedOut = learner("vi");
		users.setMarketingConsent(optedOut, false, null);
		progress(optedOut, DUE);
		AppUser oddData = learner("vi");
		progress(oddData, "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": \"soon\"}}}");
		learner("vi"); // no progress

		assertThat(reminders.run(now)).isEqualTo(1);

		assertThat(remindedToday()).containsExactly(neverAsked.id());
	}

	@Test
	void givenCardsDueAroundVietnamMidnight_whenRun_thenEverythingDueTodayCounts_andTomorrowDoesNot() {
		AppUser tonight = learner("vi");
		progress(tonight, card(tomorrow().minusMillis(1)));
		AppUser midnight = learner("vi");
		progress(midnight, card(tomorrow()));

		assertThat(reminders.run(now)).isEqualTo(1);
		assertThat(remindedToday()).containsExactly(tonight.id());
		progress(midnight, card(tomorrow()));
		assertThat(reminders.run(now.plus(Duration.ofDays(1)))).isGreaterThanOrEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from review_reminder_sent where user_id = ?", Integer.class,
				midnight.id())).isEqualTo(1);
	}

	@Test
	void givenThreeRemindersWithoutStudying_whenTheFourthIsDue_thenTheyStop_andStudyingStartsThemAgain() {
		AppUser member = learner("vi");
		progress(member, DUE);
		// Last studied before the first reminder, whatever the wall clock says (progress() stamps the real time).
		jdbc.update("update user_progress set updated_at = ? where user_id = ?",
				java.sql.Timestamp.from(now.minus(Duration.ofHours(1))), member.id());
		for (int day = 0; day < 5; day++) {
			reminders.run(now.plus(Duration.ofDays(day)));
		}
		assertThat(count(member)).isEqualTo(3);

		jdbc.update("update user_progress set updated_at = ? where user_id = ?",
				java.sql.Timestamp.from(now.plus(Duration.ofDays(5))), member.id());
		reminders.run(now.plus(Duration.ofDays(5)).plus(Duration.ofMinutes(10)));
		assertThat(count(member)).isEqualTo(4);
	}

	@Test
	void givenOldMembersWithDueCards_whenRunAfterTheDeploy_thenOnlyRecentLearnersAreMailed_upToTheDailyCap() {
		AppUser old = learner("vi");
		progress(old, DUE);
		jdbc.update("update user_progress set updated_at = ? where user_id = ?",
				java.sql.Timestamp.from(now.minus(Duration.ofDays(22))), old.id());
		AppUser weekAgo = learner("vi");
		AppUser yesterday = learner("vi");
		AppUser threeDays = learner("vi");
		Map.of(weekAgo, 7, yesterday, 1, threeDays, 3).forEach((user, days) -> {
			progress(user, DUE);
			jdbc.update("update user_progress set updated_at = ? where user_id = ?",
					java.sql.Timestamp.from(now.minus(Duration.ofDays(days))), user.id());
		});

		assertThat(reminders.run(now, new ReviewReminderProperties(true, null, null, 2))).isEqualTo(2);
		assertThat(reminders.run(now, new ReviewReminderProperties(true, null, null, 2))).isZero();
		assertThat(remindedToday()).containsExactlyInAnyOrder(yesterday.id(), threeDays.id());
	}


	@Test
	void givenReminderSentToday_whenRunAgainTodayOrOutsideTheWindow_thenNoSecondMail_andTomorrowAgain() {
		AppUser member = learner("vi");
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
	void givenReminderDisabled_whenRun_thenNothing() {
		progress(learner("vi"), DUE);
		assertThat(reminders.run(now, new ReviewReminderProperties(false, null, null, null))).isZero();
	}


	@Test
	void givenAdminSwitchedTheReminderOff_whenRun_thenNothingIsQueued_andOnAgainSends() {
		AppUser member = learner("vi");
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
	void givenBulkCapNearlyUsed_whenRun_thenOnlyWhatFitsIsSent() {
		for (int i = 0; i < 3; i++) {
			progress(learner("vi"), DUE);
		}
		long fill = mail.bulkQuota(now).studyRoom() - 2;
		jdbc.update("""
				insert into member_mail_day (user_id, day, kind, claimed_at)
				select ?, date '2001-01-01' + g, 'review_reminder', ? from generate_series(1, ?) g
				""", existingUser().id(), java.sql.Timestamp.from(now), (int) fill);

		assertThat(reminders.run(now)).isEqualTo(2);
	}

	@Test
	void givenAnotherMailToday_whenRun_thenNoReminderOnTop() {
		AppUser member = learner("vi");
		progress(member, DUE);
		jdbc.update("insert into member_mail_day (user_id, day, kind) values (?, ?, 'starter_plan')", member.id(),
				java.sql.Date.valueOf(today()));

		assertThat(reminders.run(now)).isZero();
		assertThat(count(member)).isZero();
	}


	@Test
	void minutesRoundUpAtTwoCardsAMinute() {
		assertThat(ReviewReminderService.minutes(1)).isEqualTo(1);
		assertThat(ReviewReminderService.minutes(3)).isEqualTo(2);
		assertThat(ReviewReminderService.minutes(20)).isEqualTo(10);
	}

	private int count(AppUser user) {
		return jdbc.queryForObject("select count(*) from review_reminder_sent where user_id = ?", Integer.class,
				user.id());
	}

	private static String card(Instant due) {
		return "{\"cards\": {\"kb-a\": {\"box\": 1, \"due\": %d}}}".formatted(due.toEpochMilli());
	}

	private Instant tomorrow() {
		return VnDay.startOf(today().plusDays(1));
	}

	private AppUser learner(String locale) {
		AppUser user = existingUser();
		jdbc.update("update app_user set locale = ? where id = ?", locale, user.id());
		return users.requireById(user.id());
	}

	/** Studied just before {@link #now}, not at the real clock: run after 19:40 it would count as an answer to that reminder. */
	private void progress(AppUser user, String json) {
		jdbc.update("""
				insert into user_progress (user_id, data, version, updated_at) values (?, ?::jsonb, 1, ?)
				on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at""", user.id(),
				json, java.sql.Timestamp.from(now.minus(Duration.ofMinutes(1))));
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
