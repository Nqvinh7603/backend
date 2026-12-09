package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.ImpersonationService;
import com.vinhnq.api.shared.security.Impersonation;
import com.vinhnq.api.shared.security.ImpersonationRules;
import com.vinhnq.api.shared.security.SessionImpersonation;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The owner signs in as a member (support, troubleshooting) inside their own session, for at most 30 minutes.
 * While it lasts {@code /api/me} is the member plus an {@code impersonation} field, and {@code ImpersonationRules}
 * blocks account, money, public-content and admin actions. Start and stop rotate the session id.
 */
@RestController
@Tag(name = "Admin: impersonation", description = "Owner signs in as a member, audited and time-limited")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ImpersonationController {

	private final ImpersonationService service;

	private final SessionImpersonation sessions;

	/**
	 * OWNER only: users.impersonate is owner-only (RbacPolicy never grants it to another role). CSRF-protected. 403 for the owner's own account, disabled accounts and every staff
	 * account; 404 for an unknown id. Audited as {@code impersonation.start}.
	 */
	@PostMapping("/api/admin/people/{id}/impersonate")
	@PreAuthorize("hasAuthority('PERM_users.impersonate')")
	ResponseEntity<ImpersonationBody> start(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			HttpServletRequest request, HttpServletResponse response) {
		service.start(principal.id(), id);
		Impersonation impersonation = sessions.begin(principal.id(), id, request, response);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ImpersonationBody.of(impersonation));
	}

	/** Back to the owner (new session id). 204 also when nothing was running (already expired or stopped). */
	@PostMapping(ImpersonationRules.STOP_PATH)
	ResponseEntity<Void> stop(HttpServletRequest request, HttpServletResponse response) {
		Optional<Impersonation> current = Impersonation.current();
		if (current.isPresent()) {
			sessions.end(request, response);
			service.ended(current.get(), ImpersonationService.STOPPED);
		}
		return ResponseEntity.noContent().build();
	}

	record ImpersonationBody(long by, long targetId, Instant startedAt, Instant expiresAt) {

		static ImpersonationBody of(Impersonation i) {
			return new ImpersonationBody(i.ownerId(), i.targetId(), i.startedAt(), i.expiresAt());
		}

	}

}
