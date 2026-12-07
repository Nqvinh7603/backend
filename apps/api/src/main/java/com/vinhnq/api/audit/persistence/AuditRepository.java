package com.vinhnq.api.audit.persistence;

import com.vinhnq.api.audit.domain.AuditEntry;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import com.vinhnq.api.shared.domain.PageResult;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;

@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AuditRepository {

	private final AuditLogJpaRepository jpa;

	private final JsonMapper json;

	public void append(Long actorId, String action, String target, Map<String, ?> detail) {
		jpa.append(actorId, action, target, json.writeValueAsString(detail));
	}

	/** Page {@code page} (0-based) of {@code size} entries, newest first, with the total row count. */
	public PageResult<AuditEntry> page(int page, int size) {
		Page<Object[]> rows = jpa.page(PageRequest.of(page, size));
		return new PageResult<>(rows.stream().map(row -> ((AuditLogEntity) row[0]).toDomain((String) row[1])).toList(),
				page, size, rows.getTotalElements());
	}

}
