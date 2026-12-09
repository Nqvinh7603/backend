package com.vinhnq.api.audit.application;

import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.audit.persistence.AuditRepository;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.domain.InvalidInputException;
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

	private final AuditRepository audit;

	@Transactional(propagation = Propagation.MANDATORY)
	public void record(Long actorId, String action, String target, Map<String, ?> detail) {
		audit.append(actorId, action, target, detail);
	}

	/** Numbered page (0-based), newest first, with the total for the pager. */
	@Transactional(readOnly = true)
	public PageResult<AuditEntry> page(int page, int size) {
		return audit.page(page, size, List.of());
	}

	/** Only actions starting with one of {@code prefixes} (at most five, e.g. {@code role.}, {@code feature.}). */
	@Transactional(readOnly = true)
	public PageResult<AuditEntry> page(int page, int size, List<String> prefixes) {
		if (prefixes.size() > AuditRepository.MAX_PREFIXES) {
			throw new InvalidInputException("At most " + AuditRepository.MAX_PREFIXES + " action prefixes");
		}
		return audit.page(page, size, prefixes);
	}

}
