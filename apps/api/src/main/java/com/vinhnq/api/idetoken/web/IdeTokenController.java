package com.vinhnq.api.idetoken.web;

import com.vinhnq.api.idetoken.application.IdeTokenService;
import com.vinhnq.api.idetoken.domain.IdeToken;
import com.vinhnq.api.shared.security.SessionUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** "IDE tokens" on /me/ide: a signed-in member (session + CSRF, never a bearer token) manages their plugin tokens. */
@RestController
@RequestMapping("/api/me/ide-tokens")
class IdeTokenController {

	private final IdeTokenService tokens;

	IdeTokenController(IdeTokenService tokens) {
		this.tokens = tokens;
	}

	record TokenBody(long id, String name, String prefix, Instant createdAt, Instant expiresAt, Instant lastUsedAt) {

		static TokenBody of(IdeToken t) {
			return new TokenBody(t.id(), t.name(), t.prefix(), t.createdAt(), t.expiresAt(), t.lastUsedAt());
		}

	}

	/** {@code token} is the only time the secret is ever sent. */
	record CreatedBody(String token, TokenBody info) {
	}

	record NewToken(@NotBlank @Size(max = 60) String name) {
	}

	@GetMapping
	ResponseEntity<List<TokenBody>> list(@AuthenticationPrincipal SessionUser principal) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(tokens.list(principal.id()).stream().map(TokenBody::of).toList());
	}

	@PostMapping
	ResponseEntity<CreatedBody> create(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody NewToken body) {
		IdeTokenService.Created created = tokens.create(principal.id(), body.name());
		return ResponseEntity.status(HttpStatus.CREATED)
			.cacheControl(CacheControl.noStore())
			.body(new CreatedBody(created.token(), TokenBody.of(created.info())));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void revoke(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		tokens.revoke(principal.id(), id);
	}

}
