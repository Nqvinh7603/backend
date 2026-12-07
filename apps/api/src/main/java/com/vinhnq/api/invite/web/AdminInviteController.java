package com.vinhnq.api.invite.web;

import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.CreatedInvite;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.invite.domain.InviteListItem;
import com.vinhnq.api.invite.domain.InviteStatus;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.rbac.application.RoleService;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Admin: invites", description = "Invitations")
@RequestMapping("/api/admin/invites")
@PreAuthorize("hasAuthority('PERM_invites.manage')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminInviteController {

	private final InviteService invites;

	private final CurrentUser currentUser;

	private final RoleService roles;

	@Operation(summary = "Invite someone with a role ranked below yours; the link is emailed and returned")
	@io.swagger.v3.oas.annotations.parameters.RequestBody(content = @Content(examples = @ExampleObject(
			value = """
					{"email": "nam@example.com", "role": "EDITOR", "locale": "vi"}""")))
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	CreatedInviteResponse create(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody CreateInviteRequest body,
			@RequestHeader(name = HttpHeaders.ACCEPT_LANGUAGE, required = false) String acceptLanguage) {
		CreatedInvite created = invites.create(currentUser.of(principal), body.email(),
				roles.resolve(body.roleId(), body.role()), MailLocale.resolve(body.locale(), acceptLanguage),
				Boolean.TRUE.equals(body.pro()), body.proDays());
		Invite invite = created.invite();
		return new CreatedInviteResponse(invite.id(), invite.email(), invite.role().key(), invite.role().name(),
				invite.expiresAt(), created.link(), invite.grantPro(), invite.proDays());
	}

	/** Numbered pages, newest first: {@code page} 0-based, {@code size} 1..1000; {@code total} uses the same status. */
	@GetMapping
	PageResult<InviteResponse> list(@RequestParam(required = false) String status,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		Instant now = Instant.now();
		return invites.list(parseStatus(status), page, size).map(i -> InviteResponse.from(i, now));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void revoke(@AuthenticationPrincipal SessionUser principal, @PathVariable UUID id) {
		invites.revoke(currentUser.of(principal), id);
	}

	private static InviteStatus parseStatus(String status) {
		if (status == null || status.isBlank()) {
			return null;
		}
		try {
			return InviteStatus.parse(status);
		}
		catch (IllegalArgumentException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
					"status must be pending, accepted, revoked or expired");
		}
	}

	/**
	 * The role is given by {@code roleId} or by key ({@code role}); {@code locale} (vi|en) picks the email language,
	 * default from Accept-Language, else Vietnamese.
	 */
	record CreateInviteRequest(@NotBlank @Email @Size(max = 320) String email, String role, Long roleId,
			@Pattern(regexp = "vi|en") String locale, Boolean pro, @Min(1) @Max(3650) Integer proDays) {
	}

	record CreatedInviteResponse(UUID id, String email, String role, String roleName, Instant expiresAt,
			String link, boolean pro, Integer proDays) {
	}

	record InviteResponse(UUID id, String email, String role, String roleName, InviteStatus status, Long invitedBy,
			String invitedByEmail, Instant createdAt, Instant expiresAt, Instant acceptedAt, Long acceptedBy,
			Instant revokedAt, boolean pro, Integer proDays) {

		static InviteResponse from(InviteListItem item, Instant now) {
			Invite i = item.invite();
			return new InviteResponse(i.id(), i.email(), i.role() == null ? null : i.role().key(),
					i.role() == null ? null : i.role().name(), i.status(now), i.invitedBy(),
					item.invitedByEmail(), i.createdAt(), i.expiresAt(), i.acceptedAt(), i.acceptedBy(),
					i.revokedAt(), i.grantPro(), i.proDays());
		}

	}

}
