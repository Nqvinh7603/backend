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

	/** At most this many action prefixes per query. */
	public static final int MAX_PREFIXES = 5;

	/**
	 * Page {@code page} (0-based) of {@code size} entries, newest first, with the total row count; only actions that
	 * start with one of {@code prefixes} unless it is empty.
	 */
	public PageResult<AuditEntry> page(int page, int size, List<String> prefixes) {
		PageRequest request = PageRequest.of(page, size);
		Page<Object[]> rows;
		if (prefixes.isEmpty()) {
			rows = jpa.page(request);
		}
		else {
			String[] p = new String[MAX_PREFIXES];
			for (int i = 0; i < MAX_PREFIXES; i++) {
				// Actions are lower-case words: "#" never starts one, so unused slots match nothing.
				p[i] = i < prefixes.size() ? prefixes.get(i) + "%" : "#";
			}
			rows = jpa.pageByPrefixes(p[0], p[1], p[2], p[3], p[4], request);
		}
		return new PageResult<>(rows.stream().map(row -> ((AuditLogEntity) row[0]).toDomain((String) row[1])).toList(),
				page, size, rows.getTotalElements());
	}

}
