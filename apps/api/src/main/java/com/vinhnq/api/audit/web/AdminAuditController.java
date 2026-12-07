package com.vinhnq.api.audit.web;

import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.audit.domain.AuditEntry;
import com.vinhnq.api.shared.domain.PageResult;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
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

	/** Numbered pages, newest first: {@code page} 0-based, {@code size} 1..1000; {@code total} counts every entry. */
	@GetMapping("/api/admin/audit")
	@PreAuthorize("hasAuthority('PERM_audit.read')")
	PageResult<AuditResponse> page(@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		return audit.page(page, size).map(AuditResponse::from);
	}

	record AuditResponse(long id, Long actorId, String actorEmail, String action, String target, @JsonRawValue String detail,
			Instant at) {

		static AuditResponse from(AuditEntry e) {
			return new AuditResponse(e.id(), e.actorId(), e.actorEmail(), e.action(), e.target(), e.detail(), e.at());
		}

	}

}
