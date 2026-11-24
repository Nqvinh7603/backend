package com.vinhnq.api.invite.web;

import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.Invite;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Public: the invite page shows this before sending the visitor to Google. */
@RestController
@Tag(name = "Invites", description = "Public invite preview")
class PublicInviteController {

	private final InviteService invites;

	PublicInviteController(InviteService invites) {
		this.invites = invites;
	}

	@GetMapping("/api/invites/{token}")
	InvitePreview preview(@PathVariable String token) {
		Invite invite = invites.preview(token);
		return new InvitePreview(invite.maskedEmail(), invite.role().key(), invite.role().name(), invite.expiresAt());
	}

	record InvitePreview(String email, String role, String roleName, Instant expiresAt) {
	}

}
