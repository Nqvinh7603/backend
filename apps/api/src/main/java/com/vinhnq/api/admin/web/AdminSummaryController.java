package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.AdminSummaryService;
import com.vinhnq.api.admin.domain.AdminSummary;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Admin: summary", description = "Pending counts and key numbers for the admin overview")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminSummaryController {

	private static final String PERM = "PERM_";

	private final AdminSummaryService summary;

	/** Numbers the caller may not see are {@code null}. Counts may be up to 30 s old. */
	@GetMapping("/api/admin/summary")
	@PreAuthorize("hasAnyAuthority('PERM_orders.view', 'PERM_members.approve', 'PERM_comments.moderate', 'PERM_contributions.review', 'PERM_users.read')")
	ResponseEntity<AdminSummary> get(Authentication authentication) {
		Set<String> permissions = authentication.getAuthorities()
			.stream()
			.map(GrantedAuthority::getAuthority)
			.filter(authority -> authority.startsWith(PERM))
			.map(authority -> authority.substring(PERM.length()))
			.collect(Collectors.toUnmodifiableSet());
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(summary.summaryFor(permissions));
	}

}
