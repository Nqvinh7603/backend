package com.vinhnq.api.audit.persistence;

import com.vinhnq.api.audit.domain.AuditEntry;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

@Repository
public class AuditRepository {

	private final AuditLogJpaRepository jpa;

	private final JsonMapper json;

	AuditRepository(AuditLogJpaRepository jpa, JsonMapper json) {
		this.jpa = jpa;
		this.json = json;
	}

	public void append(Long actorId, String action, String target, Map<String, ?> detail) {
		jpa.append(actorId, action, target, json.writeValueAsString(detail));
	}

	/** Up to {@code limit} entries with id below {@code before} (all when null), newest first. */
	public List<AuditEntry> pageBefore(Long before, int limit) {
		return jpa.pageBefore(before, Limit.of(limit))
			.stream()
			.map(row -> ((AuditLogEntity) row[0]).toDomain((String) row[1]))
			.toList();
	}

}
