package com.vinhnq.api.audit.web;

import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.audit.domain.AuditPage;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Admin: audit", description = "Audit log")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminAuditController {

	private final AuditService audit;

	/** Keyset pagination: follow {@code nextBefore}. (A legacy {@code page} parameter is ignored.) */
	@GetMapping("/api/admin/audit")
	@PreAuthorize("hasAuthority('PERM_audit.read')")
	AuditPageResponse page(@RequestParam(required = false) @Min(1) Long before,
			@RequestParam(defaultValue = "" + AuditService.DEFAULT_LIMIT) @Min(1) @Max(AuditService.MAX_LIMIT) int limit) {
		AuditPage page = audit.page(before, limit);
		return new AuditPageResponse(page.items().stream().map(AuditResponse::from).toList(), page.nextBefore());
	}

	record AuditPageResponse(List<AuditResponse> items, Long nextBefore) {
	}

	record AuditResponse(long id, Long actorId, String actorEmail, String action, String target, @JsonRawValue String detail,
			Instant at) {

		static AuditResponse from(AuditEntry e) {
			return new AuditResponse(e.id(), e.actorId(), e.actorEmail(), e.action(), e.target(), e.detail(), e.at());
		}

	}

}
