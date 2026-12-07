package com.vinhnq.api.contribution.persistence;

import com.vinhnq.api.contribution.domain.Contribution;
import com.vinhnq.api.contribution.domain.ContributionStatus;
import com.vinhnq.api.contribution.domain.ContributionType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

@Entity
@Immutable
@Table(name = "contribution")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class ContributionEntity {

	@Id
	private UUID id;

	@Column(name = "author_id")
	private long authorId;

	@Enumerated(EnumType.STRING)
	private ContributionType type;

	@Column(name = "post_slug")
	private String postSlug;

	private String locale;

	private String title;

	private String body;

	private String level;

	private String answer;

	@Enumerated(EnumType.STRING)
	private ContributionStatus status;

	@Column(name = "reviewer_id")
	private Long reviewerId;

	@Column(name = "review_note")
	private String reviewNote;

	@Column(name = "created_at")
	private Instant createdAt;

	@Column(name = "reviewed_at")
	private Instant reviewedAt;

	private String topic;

	private String context;

	@Column(name = "credit_name")
	private String creditName;

	@Column(name = "terms_version")
	private String termsVersion;

	@Column(name = "terms_accepted_at")
	private Instant termsAcceptedAt;

	@Column(name = "content_slug")
	private String contentSlug;

	@Column(name = "rewarded_at")
	private Instant rewardedAt;

	Contribution toDomain() {
		return new Contribution(id, authorId, type, postSlug, locale, title, body, level, answer, status, reviewerId,
				reviewNote, createdAt, reviewedAt, topic, context, creditName, termsVersion, termsAcceptedAt, contentSlug,
				rewardedAt);
	}

}
