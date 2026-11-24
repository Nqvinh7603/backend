package com.vinhnq.api.audit.persistence;

import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.shared.domain.PageResult;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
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

	public PageResult<AuditEntry> page(int page, int size) {
		Page<Object[]> rows = jpa.pageWithActor(PageRequest.of(page, size));
		return new PageResult<>(rows.map(row -> ((AuditLogEntity) row[0]).toDomain((String) row[1])).getContent(),
				page, size, rows.getTotalElements());
	}

}
