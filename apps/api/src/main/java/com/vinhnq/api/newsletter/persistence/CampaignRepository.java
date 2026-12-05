package com.vinhnq.api.newsletter.persistence;

import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.newsletter.domain.AnnouncedPost;
import com.vinhnq.api.newsletter.domain.Campaign;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CampaignRepository {

	private final NewsletterCampaignJpaRepository jpa;

	/** The new campaign, or empty if this slug was already announced. */
	public Optional<Long> insert(String slug, String title, String postUrl, long sentBy, int recipients) {
		if (jpa.insert(slug, title, postUrl, sentBy, recipients) == 0) {
			return Optional.empty();
		}
		return jpa.findByPostSlug(slug).map(c -> c.id);
	}

	/** Recipients actually queued (subscribers over the monthly marketing cap are skipped). */
	public void setRecipients(long id, int recipients) {
		jpa.setRecipients(id, recipients);
	}

	public List<Long> unfinishedIds() {
		return jpa.findUnfinished().stream().map(c -> c.id).toList();
	}

	public void finish(long id, DeliveryStats stats) {
		jpa.finish(id, (int) stats.sent(), (int) stats.failed());
	}

	public List<AnnouncedPost> announced() {
		return jpa.findAllNewestFirst().stream().map(c -> new AnnouncedPost(c.postSlug, c.id, c.createdAt)).toList();
	}

	/** Newest first; unfinished campaigns take their counts from {@code live}. */
	public List<Campaign> recent(Map<Long, DeliveryStats> live) {
		return jpa.findRecent().stream().map(c -> toDomain(c, live.getOrDefault(c.id, DeliveryStats.NONE))).toList();
	}

	public List<Long> recentIds() {
		return jpa.findRecent().stream().map(c -> c.id).toList();
	}

	private static Campaign toDomain(NewsletterCampaignEntity c, DeliveryStats live) {
		boolean finished = c.finishedAt != null;
		return new Campaign(c.id, c.postSlug, c.title, c.postUrl, c.sentBy, c.sentByEmail, c.createdAt, c.recipients,
				finished ? 0 : live.pending(), finished ? c.sentCount : live.sent(),
				finished ? c.failedCount : live.failed(), c.finishedAt);
	}

}
