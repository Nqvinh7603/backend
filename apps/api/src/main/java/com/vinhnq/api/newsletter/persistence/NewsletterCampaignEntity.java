package com.vinhnq.api.newsletter.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Formula;
import org.hibernate.annotations.Immutable;

/** Read model of newsletter_campaign; writes are explicit SQL in {@link NewsletterCampaignJpaRepository}. */
@Entity
@Immutable
@Table(name = "newsletter_campaign")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class NewsletterCampaignEntity {

	@Id
	Long id;

	@Column(name = "post_slug")
	String postSlug;

	String title;

	@Column(name = "post_url")
	String postUrl;

	@Column(name = "sent_by")
	Long sentBy;

	@Formula("(select u.email from app_user u where u.id = sent_by)")
	String sentByEmail;

	@Column(name = "created_at")
	Instant createdAt;

	int recipients;

	@Column(name = "sent_count")
	Integer sentCount;

	@Column(name = "failed_count")
	Integer failedCount;

	@Column(name = "finished_at")
	Instant finishedAt;
}
