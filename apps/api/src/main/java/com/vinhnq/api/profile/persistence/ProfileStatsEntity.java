package com.vinhnq.api.profile.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

/** Anchor entity for the native queries in {@link ProfileJpaRepository}; rows are read and written with SQL. */
@Entity
@Immutable
@Table(name = "profile_stats")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class ProfileStatsEntity {

	@Id
	@Column(name = "user_id")
	Long userId;

	@Column(name = "progress_version")
	long progressVersion;

	@Column(name = "computed_at")
	Instant computedAt;
}
