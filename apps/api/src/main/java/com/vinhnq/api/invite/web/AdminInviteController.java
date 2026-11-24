package com.vinhnq.api.invite.web;

import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.CreatedInvite;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.invite.domain.InviteListItem;
import com.vinhnq.api.invite.domain.InviteStatus;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.user.application.CurrentUser;
import com.vinhnq.api.user.domain.Role;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/invites")
class AdminInviteController {

	private final InviteService invites;

	private final CurrentUser currentUser;

	private final AppProperties app;

	AdminInviteController(InviteService invites, CurrentUser currentUser, AppProperties app) {
		this.invites = invites;
		this.currentUser = currentUser;
		this.app = app;
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	CreatedInviteResponse create(@AuthenticationPrincipal OAuth2User principal,
			@Valid @RequestBody CreateInviteRequest body) {
		CreatedInvite created = invites.create(currentUser.of(principal), body.email(), body.role());
		Invite invite = created.invite();
		String link = app.baseUrl() + "/invite/" + created.token().value();
		return new CreatedInviteResponse(invite.id(), invite.email(), invite.role(), invite.expiresAt(), link);
	}

	@GetMapping
	List<InviteResponse> list(@RequestParam(required = false) String status) {
		Instant now = Instant.now();
		return invites.list(parseStatus(status)).stream().map(i -> InviteResponse.from(i, now)).toList();
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void revoke(@AuthenticationPrincipal OAuth2User principal, @PathVariable UUID id) {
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

	record CreateInviteRequest(@NotBlank @Email @Size(max = 320) String email, @NotNull Role role) {
	}

	record CreatedInviteResponse(UUID id, String email, Role role, Instant expiresAt, String link) {
	}

	record InviteResponse(UUID id, String email, Role role, InviteStatus status, long invitedBy,
			String invitedByEmail, Instant createdAt, Instant expiresAt, Instant acceptedAt, Long acceptedBy,
			Instant revokedAt) {

		static InviteResponse from(InviteListItem item, Instant now) {
			Invite i = item.invite();
			return new InviteResponse(i.id(), i.email(), i.role(), i.status(now), i.invitedBy(),
					item.invitedByEmail(), i.createdAt(), i.expiresAt(), i.acceptedAt(), i.acceptedBy(),
					i.revokedAt());
		}

	}

}
