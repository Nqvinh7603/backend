package com.vinhnq.api.mail.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.shared.domain.VnDay;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

/** One study / marketing mail per member and Vietnam day, whatever its kind; every one with a one-click unsubscribe. */
class MailFrequencyTest extends IntegrationTestSupport {

	@Autowired
	MailService mail;

	@Autowired
	OutboxDispatcher dispatcher;

	@Autowired
	TransactionTemplate tx;

	private final LocalDate today = VnDay.of(Instant.now());

	private final Instant now = Instant.now();

	private long campaign;

	@BeforeEach
	void setUp() {
		deliverMail();
		jdbc.update("update member_mail_day set claimed_at = '2000-01-01'");
		campaign = jdbc.queryForObject("""
				insert into mail_campaign (type, status, name, title, content, audience, recipients)
				values ('ANNOUNCEMENT', 'SENDING', 'freq', 'freq', '{}'::jsonb, '{}'::jsonb, 0) returning id""", Long.class);
	}

	@Test
	void givenAReminderAt2359_whenStarterMailComesTheSameDay_thenRefused_andOneMinuteLaterAccepted() {
		AppUser member = existingUser();
		Instant beforeMidnight = VnDay.startOf(LocalDate.of(2027, 3, 2)).minusSeconds(60);

		assertThat(study(member, MailKinds.REVIEW_REMINDER, beforeMidnight)).isTrue();
		assertThat(study(member, MailKinds.STARTER_PLAN, beforeMidnight.plusSeconds(59))).isFalse();
		assertThat(study(member, MailKinds.STARTER_PLAN, beforeMidnight.plusSeconds(60))).isTrue();
	}

	@Test
	void givenStudyMailToday_whenACampaignRowIsDue_thenItWaitsForEightTomorrowMorning_withoutSpendingAnAttempt() {
		AppUser member = existingUser();
		assertThat(study(member, MailKinds.REVIEW_REMINDER, now)).isTrue();
		campaignMail(member, MailKinds.OFFER);

		while (dispatcher.deliverDue(now) > 0) {
			// drain
		}

		Map<String, Object> row = campaignRow(member);
		assertThat(row.get("status")).isEqualTo("PENDING");
		assertThat(row.get("attempts")).isEqualTo(0);
		assertThat(((Timestamp) row.get("next_attempt_at")).toInstant())
			.isEqualTo(today.plusDays(1).atTime(8, 0).atZone(VnDay.ZONE).toInstant());
	}

	@Test
	void givenTwoCampaignsAndAStudyMail_whenSent_thenOnlyTheFirstCampaignReachesTheMemberToday() {
		AppUser member = existingUser();
		campaignMail(member, MailKinds.OFFER);
		campaignMail(member, MailKinds.ANNOUNCEMENT);

		deliverMail();

		assertThat(mailbox.sentTo(member.email())).hasSize(1);
		assertThat(study(member, MailKinds.REVIEW_REMINDER, now)).isFalse();
	}

	@Test
	void givenTheFirstAttemptFailed_whenRetriedTheSameDay_thenItsOwnClaimDoesNotBlockIt() {
		AppUser member = existingUser();
		campaignMail(member, MailKinds.OFFER);
		mailbox.failing(true);
		dispatcher.deliverDue();
		mailbox.failing(false);
		jdbc.update("update mail_outbox set next_attempt_at = now() where campaign_id = ?", campaign);

		deliverMail();

		assertThat(mailbox.sentTo(member.email())).hasSize(1);
	}

	@Test
	void givenANoAfterTheCampaignWasQueued_whenItsTurnComes_thenTheMailIsDropped() {
		AppUser optedOut = existingUser();
		campaignMail(optedOut, MailKinds.OFFER);
		users.setMarketingConsent(optedOut, false, null);
		AppUser newsletterOff = existingUser();
		campaignMail(newsletterOff, MailKinds.NEW_POST); // notify_new_posts is off
		AppUser stays = existingUser();
		campaignMail(stays, MailKinds.OFFER);

		deliverMail();

		assertThat(mailbox.sentTo(optedOut.email())).isEmpty();
		assertThat(mailbox.sentTo(newsletterOff.email())).isEmpty();
		assertThat(mailbox.sentTo(stays.email())).hasSize(1);
		assertThat(jdbc.queryForObject("select count(*) from mail_outbox where campaign_id = ? and status = 'PENDING'",
				Integer.class, campaign)).isZero();
	}

	@Test
	void givenAccountMail_thenItIgnoresTheDailyRule_andStudyKindsCannotTakeThatWay() {
		AppUser member = existingUser();
		study(member, MailKinds.REVIEW_REMINDER, now);
		tx.executeWithoutResult(s -> mail.enqueue(new MailMessage(MailKinds.RESET_PASSWORD, member.email(), "s", "h", "t")));
		deliverMail();
		assertThat(mailbox.sentTo(member.email())).hasSize(2);

		for (String kind : MailKinds.MARKETING) {
			assertThatThrownBy(() -> tx.executeWithoutResult(s -> mail.enqueue(message(member, kind))))
				.isInstanceOf(IllegalArgumentException.class);
		}
	}

	@Test
	void givenNoOneClickUnsubscribe_thenStudyAndMarketingMailIsRefused() {
		AppUser member = existingUser();
		MailMessage bare = new MailMessage(MailKinds.OFFER, member.email(), "s", "h", "t");
		assertThatThrownBy(() -> tx.executeWithoutResult(s -> mail.enqueueStudy(member.id(), now, bare)))
			.hasMessageContaining("unsubscribe");
		assertThatThrownBy(
				() -> tx.executeWithoutResult(s -> mail.enqueueMarketing(member.id(), "offer", campaign, now, bare)))
			.hasMessageContaining("unsubscribe");
	}

	@Test
	void givenTheMonthlyOfferCapIsReached_whenAnOfferIsRefused_thenTheDayStaysFreeForStudyMail() {
		AppUser member = existingUser();
		Instant month = Instant.parse("2027-03-15T03:00:00Z");
		jdbc.update("insert into marketing_send (user_id, kind, queued_at) select ?, 'offer', ? from generate_series(1, ?)",
				member.id(), Timestamp.from(month.minus(Duration.ofDays(2))), MarketingCap.PER_MONTH);

		Boolean queued = tx.execute(s -> mail.enqueueMarketing(member.id(), MailKinds.PRO_EXPIRY_OFFER, null, month,
				message(member, MailKinds.PRO_EXPIRY_OFFER)));

		assertThat(queued).isFalse();
		assertThat(study(member, MailKinds.REVIEW_REMINDER, month)).isTrue();
	}

	private boolean study(AppUser member, String kind, Instant at) {
		return Boolean.TRUE.equals(tx.execute(s -> mail.enqueueStudy(member.id(), at, message(member, kind))));
	}

	private void campaignMail(AppUser member, String kind) {
		tx.executeWithoutResult(s -> mail.enqueueMarketing(member.id(), kind, campaign, now, message(member, kind)));
	}

	private static MailMessage message(AppUser member, String kind) {
		return new MailMessage(kind, member.email(), "s", "h", "t", "https://steelreed.test/u");
	}

	private Map<String, Object> campaignRow(AppUser member) {
		return jdbc.queryForMap("select status, attempts, next_attempt_at from mail_outbox where recipient = ? and campaign_id = ?",
				member.email(), campaign);
	}

}
