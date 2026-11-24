package com.vinhnq.api.audit.web;

import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.shared.domain.PageResult;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AdminAuditController {

	private final AuditService audit;

	AdminAuditController(AuditService audit) {
		this.audit = audit;
	}

	@GetMapping("/api/admin/audit")
	@PreAuthorize("hasAuthority('PERM_audit.read')")
	PageResult<AuditResponse> page(@RequestParam(defaultValue = "0") @Min(0) int page) {
		return audit.page(page).map(AuditResponse::from);
	}

	record AuditResponse(long id, Long actorId, String actorEmail, String action, String target, @JsonRawValue String detail,
			Instant at) {

		static AuditResponse from(AuditEntry e) {
			return new AuditResponse(e.id(), e.actorId(), e.actorEmail(), e.action(), e.target(), e.detail(), e.at());
		}

	}

}
