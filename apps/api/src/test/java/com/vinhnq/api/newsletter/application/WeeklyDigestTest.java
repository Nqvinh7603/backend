package com.vinhnq.api.newsletter.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** The Monday digest: off by default, once a week, only to members with something to say. */
class WeeklyDigestTest extends IntegrationTestSupport {

	@Autowired
	WeeklyDigestService digests;

	@Autowired
	MailAutomations automations;

	/** This week's Monday, 19:40 Vietnam time. */
	private final LocalDate monday = LocalDate.now(ReengageService.ZONE).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

	private final Instant now = monday.atTime(LocalTime.of(19, 40)).atZone(ReengageService.ZONE).toInstant();

	/** Members left over from other tests count as already sent this week. */
	@BeforeEach
	void isolate() {
		awaitEvents();
		jdbc.update("insert into weekly_digest_sent (user_id, week, sent_at) select id, ?, '2000-01-01' from app_user "
				+ "on conflict do nothing", java.sql.Date.valueOf(monday));
		jdbc.update("update member_mail_day set claimed_at = '2000-01-01'");
		// Campaign mail of other tests counts against the same daily bulk cap.
		jdbc.update("update mail_outbox set sent_at = '2000-01-01' where campaign_id is not null and status = 'SENT'");
	}

	@Test
	void givenDigestSwitchedOn_whenMondayEvening_thenOneMailWithLastWeekStreakAndDue_onceAWeek_andNothingToSaySkipped() {
		AppUser active = member();
		progress(active, """
				{"days": {"%s": {"cards": 4}, "%s": {"cards": 3}, "%s": {"cards": 1}, "%s": {"cards": 2}},
				 "cards": {"kb-a": {"box": 1, "due": 1}, "kb-b": {"box": 1, "due": 2}}}
				""".formatted(monday.minusDays(7), monday.minusDays(2), monday.minusDays(1), monday));
		AppUser quiet = member();
		progress(quiet, "{\"days\": {}, \"cards\": {}}");
		AppUser optedOut = existingUser();
		users.setMarketingConsent(optedOut, false, null);
		progress(optedOut, "{\"days\": {\"%s\": {\"cards\": 5}}}".formatted(monday.minusDays(3)));
		AppUser owner = existingUser(SystemRole.OWNER);

		assertThat(digests.run(now)).as("off until the owner switches it on").isZero();
		automations.setEnabled(owner.id(), MailAutomation.WEEKLY_DIGEST, true);
		try {
			assertThat(digests.run(now.minusSeconds(3600))).as("before 19:30").isZero();
			assertThat(digests.run(now)).isEqualTo(1);
			assertThat(digests.run(now.plusSeconds(600))).as("once a week").isZero();
		}
		finally {
			automations.setEnabled(owner.id(), MailAutomation.WEEKLY_DIGEST, false);
		}

		FakeMailConfiguration.SentMail mail = lastMailTo(active.email());
		assertThat(mail.subject()).isEqualTo("Tuần qua của bạn trên SteelReed");
		assertThat(mail.html()).contains("Tuần qua bạn đã học 8 câu")
			.contains("Chuỗi ngày học: 3 ngày liên tiếp.")
			.contains("Đang có 2 câu đến hạn ôn.")
			.contains("/interview/review/?ref=email-digest")
			.contains("/unsubscribe/?token=");
		for (AppUser other : List.of(quiet, optedOut)) {
			assertThat(mailbox.sentTo(other.email())).isEmpty();
		}
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				active.id())).as("not an offer: leaves the monthly cap alone").isZero();
	}

	@Test
	void streakCountsConsecutiveDaysEndingTodayOrYesterday() {
		LocalDate today = LocalDate.of(2026, 12, 7);
		assertThat(WeeklyDigestService.streak(List.of("2026-12-04", "2026-12-05", "2026-12-06"), today)).isEqualTo(3);
		assertThat(WeeklyDigestService.streak(List.of("2026-12-05", "2026-12-06", "2026-12-07"), today)).isEqualTo(3);
		assertThat(WeeklyDigestService.streak(List.of("2026-12-04"), today)).isZero();
	}

	private AppUser member() {
		return existingUser();
	}

	private void progress(AppUser user, String json) {
		jdbc.update("""
				insert into user_progress (user_id, data, version, updated_at) values (?, cast(? as jsonb), 1, now())
				on conflict (user_id) do update set data = excluded.data, updated_at = now()""", user.id(), json);
	}

}
