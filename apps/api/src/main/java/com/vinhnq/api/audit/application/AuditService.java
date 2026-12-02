package com.vinhnq.api.audit.application;

import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.audit.domain.AuditPage;
import com.vinhnq.api.audit.persistence.AuditRepository;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Append-only audit trail; writes join the caller's transaction so the row commits with the change. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AuditService {

	public static final int DEFAULT_LIMIT = 50;

	public static final int MAX_LIMIT = 100;

	private final AuditRepository audit;

	@Transactional(propagation = Propagation.MANDATORY)
	public void record(Long actorId, String action, String target, Map<String, ?> detail) {
		audit.append(actorId, action, target, detail);
	}

	/** Reads one row more than asked to know whether another page exists. */
	@Transactional(readOnly = true)
	public AuditPage page(Long before, int limit) {
		List<AuditEntry> rows = audit.pageBefore(before, limit + 1);
		if (rows.size() <= limit) {
			return new AuditPage(rows, null);
		}
		List<AuditEntry> page = rows.subList(0, limit);
		return new AuditPage(List.copyOf(page), page.getLast().id());
	}

}
