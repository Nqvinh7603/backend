package com.vinhnq.api.audit.persistence;

import com.vinhnq.api.audit.domain.AuditEntry;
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

@Entity
@Immutable
@Table(name = "audit_log")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class AuditLogEntity {

	@Id
	private Long id;

	@Column(name = "actor_id")
	private Long actorId;

	private String action;

	private String target;

	@JdbcTypeCode(SqlTypes.JSON)
	private String detail;

	private Instant at;

	AuditEntry toDomain(String actorEmail) {
		return new AuditEntry(id, actorId, actorEmail, action, target, detail, at);
	}

}
