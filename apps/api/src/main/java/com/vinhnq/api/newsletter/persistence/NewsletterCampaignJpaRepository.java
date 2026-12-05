package com.vinhnq.api.newsletter.persistence;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

interface NewsletterCampaignJpaRepository extends Repository<NewsletterCampaignEntity, Long> {

	/** 0 when the slug already has a campaign: the unique constraint is the idempotency key. */
	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			insert into newsletter_campaign (post_slug, title, post_url, sent_by, recipients)
			values (:slug, :title, :postUrl, :sentBy, :recipients)
			on conflict (post_slug) do nothing
			""")
	int insert(String slug, String title, String postUrl, long sentBy, int recipients);

	Optional<NewsletterCampaignEntity> findByPostSlug(String postSlug);

	@Query("select c from NewsletterCampaignEntity c order by c.createdAt desc, c.id desc limit 100")
	List<NewsletterCampaignEntity> findRecent();

	@Query("select c from NewsletterCampaignEntity c order by c.createdAt desc, c.id desc")
	List<NewsletterCampaignEntity> findAllNewestFirst();

	@Query("select c from NewsletterCampaignEntity c where c.finishedAt is null")
	List<NewsletterCampaignEntity> findUnfinished();

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = """
			update newsletter_campaign set sent_count = :sent, failed_count = :failed, finished_at = now()
			where id = :id and finished_at is null
			""")
	int finish(long id, int sent, int failed);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query(nativeQuery = true, value = "update newsletter_campaign set recipients = :recipients where id = :id")
	int setRecipients(long id, int recipients);

}
