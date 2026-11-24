package com.vinhnq.api.mail.persistence;

import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface MailOutboxJpaRepository extends Repository<MailOutboxEntity, Long> {

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into mail_outbox (kind, recipient, subject, html_body, text_body)
			values (:kind, :recipient, :subject, :html, :text)
			""")
	int insert(String kind, String recipient, String subject, String html, String text);

	/**
	 * Due rows, locked for this transaction; rows another sender holds are skipped, so several instances can
	 * poll concurrently without double-sending.
	 */
	@Query(nativeQuery = true, value = """
			select * from mail_outbox
			where status = 'PENDING' and next_attempt_at <= now()
			order by next_attempt_at, id
			limit :batch
			for update skip locked
			""")
	List<MailOutboxEntity> claimDue(int batch);

	@Modifying
	@Query(nativeQuery = true,
			value = "update mail_outbox set status = 'SENT', sent_at = now(), attempts = attempts + 1 where id = :id")
	int markSent(long id);

	@Modifying
	@Query(nativeQuery = true, value = """
			update mail_outbox set attempts = attempts + 1, next_attempt_at = :nextAttemptAt, last_error = :error
			where id = :id
			""")
	int markRetry(long id, Instant nextAttemptAt, String error);

	@Modifying
	@Query(nativeQuery = true, value = """
			update mail_outbox set status = 'FAILED', attempts = attempts + 1, last_error = :error where id = :id
			""")
	int markFailed(long id, String error);

	@Query(nativeQuery = true, value = """
			select count(*) from mail_outbox where recipient = :recipient and kind = :kind and created_at > :since
			""")
	long countSince(String recipient, String kind, Instant since);

	@Modifying
	@Query(nativeQuery = true, value = "delete from mail_outbox where status <> 'PENDING' and created_at < :before")
	int deleteFinishedBefore(Instant before);

}
