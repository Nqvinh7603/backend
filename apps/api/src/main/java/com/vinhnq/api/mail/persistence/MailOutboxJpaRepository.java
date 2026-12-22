package com.vinhnq.api.mail.persistence;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface MailOutboxJpaRepository extends Repository<MailOutboxEntity, Long> {

	@Modifying(flushAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into mail_outbox (kind, recipient, subject, html_body, text_body, list_unsubscribe, campaign_id,
			                         user_id)
			values (:kind, :recipient, :subject, :html, :text, :listUnsubscribe, :campaignId, :userId)
			""")
	int insert(String kind, String recipient, String subject, String html, String text, String listUnsubscribe,
			Long campaignId, Long userId);

	/**
	 * Due transactional rows, locked for this transaction; rows another sender holds are skipped, so several
	 * instances can poll concurrently without double-sending.
	 */
	@Query(nativeQuery = true, value = """
			select * from mail_outbox
			where status = 'PENDING' and next_attempt_at <= now() and campaign_id is null
			order by next_attempt_at, id
			limit :batch
			for update skip locked
			""")
	List<MailOutboxEntity> claimDue(int batch);

	/** Same for bulk (campaign) rows, oldest campaign first. */
	@Query(nativeQuery = true, value = """
			select * from mail_outbox
			where status = 'PENDING' and next_attempt_at <= now() and campaign_id is not null
			order by campaign_id, next_attempt_at, id
			limit :batch
			for update skip locked
			""")
	List<MailOutboxEntity> claimDueBulk(int batch);

	@Query(nativeQuery = true, value = """
			select count(*) from mail_outbox where campaign_id is not null and status = 'SENT' and sent_at > :since
			""")
	long countBulkSentSince(Instant since);

	/** Rows {campaign_id, status, count} of the given campaigns. */
	@Query(nativeQuery = true, value = """
			select campaign_id, status, count(*) from mail_outbox where campaign_id in (:campaignIds)
			group by campaign_id, status
			""")
	List<Object[]> countByCampaign(Collection<Long> campaignIds);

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
	@Query(nativeQuery = true, value = "update mail_outbox set next_attempt_at = :until where id = :id")
	int postpone(long id, Instant until);

	@Modifying
	@Query(nativeQuery = true, value = "delete from mail_outbox where id = :id")
	int delete(long id);

	@Modifying
	@Query(nativeQuery = true, value = """
			update mail_outbox set status = 'FAILED', attempts = attempts + 1, last_error = :error where id = :id
			""")
	int markFailed(long id, String error);

	/** Mails that count against the provider's daily allowance: sent since {@code since}, or transactional still queued. */
	@Query(nativeQuery = true, value = """
			select count(*) from mail_outbox
			where (status = 'SENT' and sent_at > :since) or (status = 'PENDING' and campaign_id is null)
			""")
	long countProviderUseSince(Instant since);

	@Query(nativeQuery = true, value = """
			select count(*) from mail_outbox where recipient = :recipient and kind = :kind and created_at > :since
			""")
	long countSince(String recipient, String kind, Instant since);

	@Modifying
	@Query(nativeQuery = true, value = "delete from mail_outbox where campaign_id = :campaignId and status = 'PENDING'")
	int deletePending(long campaignId);

	@Modifying
	@Query(nativeQuery = true, value = "delete from mail_outbox where status <> 'PENDING' and created_at < :before")
	int deleteFinishedBefore(Instant before);

}
