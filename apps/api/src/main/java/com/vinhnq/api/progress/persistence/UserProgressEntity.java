package com.vinhnq.api.progress.persistence;

import com.vinhnq.api.progress.domain.Progress;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Read model of user_progress; writes are conditional SQL in {@link UserProgressJpaRepository}. */
@Entity
@Immutable
@Table(name = "user_progress")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class UserProgressEntity {

	@Id
	@Column(name = "user_id")
	private Long userId;

	@JdbcTypeCode(SqlTypes.JSON)
	private String data;

	private long version;

	@Column(name = "updated_at")
	private Instant updatedAt;

	long userId() {
		return userId;
	}

	Progress toDomain() {
		return new Progress(version, data, updatedAt);
	}

}
