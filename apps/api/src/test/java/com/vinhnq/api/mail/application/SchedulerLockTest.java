package com.vinhnq.api.mail.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.domain.MailMessage;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

/** With several replicas, only the instance holding the ShedLock row runs a scheduled job. */
class SchedulerLockTest extends IntegrationTestSupport {

	@Autowired
	OutboxPoller poller;

	@Autowired
	MailService mail;

	@Autowired
	TransactionTemplate tx;

	@AfterEach
	void releaseLock() {
		jdbc.update("update shedlock set lock_until = timezone('utc', now()) - interval '1 second' where name = 'mail-outbox-poll'");
	}

	@Test
	void givenScheduledPoll_whenItRuns_thenItTakesTheShedLockRow() {
		poller.poll();

		Map<String, Object> lock = jdbc.queryForMap("select locked_by, locked_at from shedlock where name = ?",
				"mail-outbox-poll");
		assertThat((String) lock.get("locked_by")).isNotBlank();
		assertThat(lock.get("locked_at")).isNotNull();
	}

	@Test
	void givenAnotherReplicaHoldsTheLock_whenPollRuns_thenItSkipsAndSendsNothing() {
		deliverMail();
		poller.poll();
		jdbc.update("update shedlock set lock_until = timezone('utc', now()) + interval '1 hour', locked_by = 'replica-2' "
				+ "where name = 'mail-outbox-poll'");
		String to = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(new MailMessage("test", to, "S", "<p>h</p>", "t")));

		poller.poll();

		assertThat(mailbox.sentTo(to)).isEmpty();
		assertThat(jdbc.queryForObject("select status from mail_outbox where recipient = ?", String.class, to))
			.isEqualTo("PENDING");
		releaseLock();
		poller.poll();
		assertThat(mailbox.sentTo(to)).hasSize(1);
	}

}
