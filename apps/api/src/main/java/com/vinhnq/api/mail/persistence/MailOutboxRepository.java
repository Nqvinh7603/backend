package com.vinhnq.api.mail.persistence;

import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.OutboxMail;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class MailOutboxRepository {

	private static final int MAX_ERROR_LENGTH = 1000;

	private final MailOutboxJpaRepository jpa;

	public void add(MailMessage message) {
		insert(message, null, null);
	}

	/** Study / marketing mail to a member; {@code campaignId} set = bulk, null = automated. */
	public void addFor(long userId, Long campaignId, MailMessage message) {
		insert(message, campaignId, userId);
	}

	/** Transactional mail only. Must run inside a transaction: the row locks keep two senders apart. */
	public List<OutboxMail> claimDue(int batch) {
		return jpa.claimDue(batch).stream().map(MailOutboxEntity::toDomain).toList();
	}

	/** Bulk (campaign) mail only; same locking as {@link #claimDue}. */
	public List<OutboxMail> claimDueBulk(int batch) {
		return batch <= 0 ? List.of() : jpa.claimDueBulk(batch).stream().map(MailOutboxEntity::toDomain).toList();
	}

	public long countBulkSentSince(Instant since) {
		return jpa.countBulkSentSince(since);
	}

	public Map<Long, DeliveryStats> statsByCampaign(Collection<Long> campaignIds) {
		if (campaignIds.isEmpty()) {
			return Map.of();
		}
		Map<Long, long[]> counts = new HashMap<>();
		for (Object[] row : jpa.countByCampaign(campaignIds)) {
			long[] c = counts.computeIfAbsent(((Number) row[0]).longValue(), id -> new long[3]);
			long n = ((Number) row[2]).longValue();
			switch ((String) row[1]) {
				case "PENDING" -> c[0] += n;
				case "SENT" -> c[1] += n;
				default -> c[2] += n;
			}
		}
		Map<Long, DeliveryStats> stats = new HashMap<>();
		counts.forEach((id, c) -> stats.put(id, new DeliveryStats(c[0], c[1], c[2])));
		return stats;
	}

	private void insert(MailMessage message, Long campaignId, Long userId) {
		jpa.insert(message.kind(), message.to(), message.subject(), message.html(), message.text(),
				message.listUnsubscribe(), campaignId, userId);
	}

	public void markSent(long id) {
		jpa.markSent(id);
	}

	public void markRetry(long id, Instant nextAttemptAt, String error) {
		jpa.markRetry(id, nextAttemptAt, truncate(error));
	}

	/** Not today: back in the queue, no attempt spent. */
	public void postpone(long id, Instant until) {
		jpa.postpone(id, until);
	}

	public void delete(long id) {
		jpa.delete(id);
	}

	public void markFailed(long id, String error) {
		jpa.markFailed(id, truncate(error));
	}

	public long countProviderUseSince(Instant since) {
		return jpa.countProviderUseSince(since);
	}

	public long countSince(String recipient, String kind, Instant since) {
		return jpa.countSince(recipient, kind, since);
	}

	public int deletePending(long campaignId) {
		return jpa.deletePending(campaignId);
	}

	public int deleteFinishedBefore(Instant before) {
		return jpa.deleteFinishedBefore(before);
	}

	private static String truncate(String error) {
		String value = error == null ? "unknown" : error;
		return value.length() > MAX_ERROR_LENGTH ? value.substring(0, MAX_ERROR_LENGTH) : value;
	}

}
