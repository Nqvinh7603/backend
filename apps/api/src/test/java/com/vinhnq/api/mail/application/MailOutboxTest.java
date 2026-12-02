package com.vinhnq.api.mail.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.rbac.domain.SystemRole;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class MailOutboxTest extends IntegrationTestSupport {

	@Autowired
	MailService mail;

	@Autowired
	InviteService invites;

	@Autowired
	TransactionTemplate tx;

	@Autowired
	RoleService roles;

	@Autowired
	MailComposer composer;

	@BeforeEach
	void drainOthers() {
		deliverMail();
	}

	@AfterEach
	void healSmtp() {
		mailbox.failing(false);
		mailbox.failNext(0);
	}

	@Test
	void givenCommittedTransaction_whenDispatching_thenSentOnceAsMultipartAndMarkedSent() {
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(message(to)));

		deliverMail();
		deliverMail();

		assertThat(mailbox.sentTo(to)).hasSize(1).first().satisfies(m -> {
			assertThat(m.text()).contains("plain body");
			assertThat(m.html()).contains("<b>html body</b>");
			assertThat(m.fromName()).isEqualTo("SteelReed");
		});
		assertThat(row(to).get("status")).isEqualTo("SENT");
	}

	@Test
	void givenOneTransientSmtpFailure_whenDispatching_thenRetriedInTheSameCall_andSentWithoutAnOutboxRetry() {
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(message(to)));
		int before = mailbox.attempts();
		mailbox.failNext(1);

		deliverMail();

		assertThat(mailbox.sentTo(to)).hasSize(1);
		assertThat(mailbox.attempts() - before).isEqualTo(2);
		assertThat(row(to).get("status")).isEqualTo("SENT");
		// One outbox delivery (markSent counts it), no failed one recorded: the retry happened inside the call.
		assertThat(((Number) row(to).get("attempts")).intValue()).isEqualTo(1);
		assertThat(row(to).get("last_error")).isNull();
	}

	@Test
	void givenRolledBackTransaction_whenDispatching_thenNothingIsSent() {
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> {
			mail.enqueue(message(to));
			s.setRollbackOnly();
		});

		deliverMail();

		assertThat(mailbox.sentTo(to)).isEmpty();
	}

	@Test
	void givenSmtpDown_whenDispatching_thenRescheduledWithBackoffAndSentLater() {
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(message(to)));
		mailbox.failing(true);

		outbox.deliverDue();

		Map<String, Object> failed = row(to);
		assertThat(failed.get("status")).isEqualTo("PENDING");
		assertThat(failed.get("attempts")).isEqualTo(1);
		assertThat((String) failed.get("last_error")).contains("SMTP unavailable");
		Boolean inFuture = jdbc.queryForObject(
				"select next_attempt_at > now() + interval '20 seconds' from mail_outbox where recipient = ?",
				Boolean.class, to);
		assertThat(inFuture).isTrue();

		mailbox.failing(false);
		jdbc.update("update mail_outbox set next_attempt_at = now() where recipient = ?", to);
		deliverMail();
		assertThat(mailbox.sentTo(to)).hasSize(1);
	}

	@Test
	void givenLastAttemptFails_whenDispatching_thenMarkedFailedAndNotRetried() {
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(message(to)));
		jdbc.update("update mail_outbox set attempts = 7 where recipient = ?", to);
		mailbox.failing(true);

		outbox.deliverDue();

		assertThat(row(to).get("status")).isEqualTo("FAILED");
		assertThat(row(to).get("attempts")).isEqualTo(8);
	}

	@Test
	void givenRowLockedByAnotherSender_whenDispatching_thenSkippedNotDoubleSent() throws Exception {
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(message(to)));
		CountDownLatch locked = new CountDownLatch(1);
		CountDownLatch release = new CountDownLatch(1);
		Thread otherSender = Thread.ofVirtual().start(() -> tx.executeWithoutResult(s -> {
			jdbc.queryForList("select id from mail_outbox where recipient = ? for update", to);
			locked.countDown();
			await(release);
		}));
		assertThat(locked.await(5, TimeUnit.SECONDS)).isTrue();

		deliverMail();
		assertThat(mailbox.sentTo(to)).isEmpty();

		release.countDown();
		otherSender.join();
		deliverMail();
		assertThat(mailbox.sentTo(to)).hasSize(1);
	}

	@Test
	void givenInviteCreated_whenDispatching_thenInviteeGetsLinkInRequestedLanguage() {
		String email = uniqueEmail();
		var created = invites.create(existingUser(SystemRole.ADMIN), email, roles.require(SystemRole.EDITOR), MailLocale.EN);

		var sent = lastMailTo(email);

		assertThat(sent.subject()).isEqualTo("You're invited to SteelReed");
		assertThat(sent.text()).contains(created.link()).contains("as Editor");
	}

	@Test
	void givenUserSuppliedName_whenRenderingTemplate_thenHtmlIsEscaped() {
		MailMessage message = composer.verifyEmail(MailLocale.VI, "x@example.com", "<script>x</script>",
				"http://localhost:3000/api/auth/verify?token=t", Duration.ofHours(24));

		assertThat(message.html()).doesNotContain("<script>").contains("&lt;script&gt;");
		assertThat(message.text()).contains("24 giờ");
	}

	private Map<String, Object> row(String to) {
		return jdbc.queryForMap("select status, attempts, last_error from mail_outbox where recipient = ?", to);
	}

	private static MailMessage message(String to) {
		return new MailMessage("test", to, "Subject", "<b>html body</b>", "plain body");
	}

	private static void await(CountDownLatch latch) {
		try {
			latch.await(10, TimeUnit.SECONDS);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

}
