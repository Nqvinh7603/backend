package com.vinhnq.api.audit.application;

import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.audit.persistence.AuditRepository;
import com.vinhnq.api.shared.domain.PageResult;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Append-only audit trail; writes join the caller's transaction so the row commits with the change. */
@Service
public class AuditService {

	public static final int PAGE_SIZE = 50;

	private final AuditRepository audit;

	AuditService(AuditRepository audit) {
		this.audit = audit;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void record(Long actorId, String action, String target, Map<String, ?> detail) {
		audit.append(actorId, action, target, detail);
	}

	@Transactional(readOnly = true)
	public PageResult<AuditEntry> page(int page) {
		return audit.page(page, PAGE_SIZE);
	}

}
