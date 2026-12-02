package com.vinhnq.api.comment.persistence;

import com.vinhnq.api.comment.domain.CommentStatus;
import com.vinhnq.api.comment.domain.TargetType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

/** Read model of comment; writes are explicit SQL in {@link CommentJpaRepository}. */
@Entity
@Immutable
@Table(name = "comment")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class CommentEntity {

	@Id
	Long id;

	@Enumerated(EnumType.STRING)
	@Column(name = "target_type")
	TargetType targetType;

	@Column(name = "target_key")
	String targetKey;

	@Column(name = "parent_id")
	Long parentId;

	@Column(name = "author_id")
	long authorId;

	String body;

	@Enumerated(EnumType.STRING)
	CommentStatus status;

	@Column(name = "report_count")
	int reportCount;

	@Column(name = "created_at")
	Instant createdAt;

	@Column(name = "edited_at")
	Instant editedAt;
}
