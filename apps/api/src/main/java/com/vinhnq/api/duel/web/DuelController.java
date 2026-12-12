package com.vinhnq.api.duel.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.duel.application.DuelService;
import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.duel.domain.DuelResult;
import com.vinhnq.api.duel.domain.DuelView;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Đấu nhanh 1v1". Opening a room and quick match need the {@code quiz_duel} flag. A room link works for any member
 * (rooms only exist because a flag holder opened one, so the owner can test with a second account); guests may look
 * at a room (names, phase, scores) once the flag is launched to members. The game itself runs over the socket
 * ({@code /api/ws/duel}); the result of a finished duel is public (share page and image).
 */
@RestController
@Tag(name = "Quiz duel", description = "Real-time 1v1 quiz duel: rooms, quick match, results")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class DuelController {

	private final DuelService duels;

	private final FeatureFlags flags;

	record CreateRequest(String topic, String level) {
	}

	record QuickRequest(String level) {
	}

	record CodeResponse(String code) {
	}

	@Operation(summary = "Open a room (topic / level optional = any); the host is seated")
	@PostMapping("/api/duels")
	ResponseEntity<DuelView> create(@AuthenticationPrincipal SessionUser principal, Authentication authentication,
			@RequestBody(required = false) CreateRequest body) {
		requireFlag(authentication);
		CreateRequest request = body == null ? new CreateRequest(null, null) : body;
		return ResponseEntity.status(HttpStatus.CREATED)
			.cacheControl(CacheControl.noStore())
			.body(duels.create(principal.id(), request.topic(), request.level()));
	}

	@Operation(summary = "A room as the caller may see it (guests: names, phase and scores only)")
	@GetMapping("/api/duels/{code}")
	ResponseEntity<DuelView> view(@PathVariable String code, Authentication authentication) {
		Long viewer = viewerId(authentication);
		if (viewer == null && !launchedToMembers()) {
			throw DuelException.notFound();
		}
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(duels.view(code, viewer));
	}

	@Operation(summary = "Take the free seat of a room")
	@PostMapping("/api/duels/{code}/join")
	ResponseEntity<DuelView> join(@AuthenticationPrincipal SessionUser principal, @PathVariable String code) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(duels.join(code, principal.id()));
	}

	@Operation(summary = "Ask for a rematch: returns the new room, kept for the opponent")
	@PostMapping("/api/duels/{code}/rematch")
	ResponseEntity<CodeResponse> rematch(@AuthenticationPrincipal SessionUser principal, @PathVariable String code) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(new CodeResponse(duels.rematch(code, principal.id())));
	}

	@Operation(summary = "Quick match (poll every ~2 s): WAITING, MATCHED with a room code, or TIMEOUT after 30 s")
	@PostMapping("/api/duels/quick")
	ResponseEntity<DuelService.Quick> quick(@AuthenticationPrincipal SessionUser principal,
			Authentication authentication, @RequestBody(required = false) QuickRequest body) {
		requireFlag(authentication);
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(duels.quick(principal.id(), body == null ? null : body.level()));
	}

	@Operation(summary = "Leave the quick-match queue")
	@DeleteMapping("/api/duels/quick")
	ResponseEntity<Void> cancelQuick(@AuthenticationPrincipal SessionUser principal) {
		duels.cancelQuick(principal.id());
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "A finished duel (public: result page and share image); no emails")
	@GetMapping("/api/duels/{code}/result")
	ResponseEntity<DuelResult> result(@PathVariable String code) {
		DuelResult result = duels.result(code).orElseThrow(DuelException::notFound);
		return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofMinutes(5)).cachePublic())
			.body(result);
	}

	@Operation(summary = "The caller's duel record (wins, losses, draws)")
	@GetMapping("/api/duels/me/stats")
	ResponseEntity<DuelResult.Stats> stats(@AuthenticationPrincipal SessionUser principal) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(duels.stats(principal.id()));
	}

	@Operation(summary = "Admin overview: duels finished today and how many were played to the end")
	@GetMapping("/api/admin/duels/stats")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<DuelResult.AdminStats> adminStats() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(duels.adminStats());
	}

	private void requireFlag(Authentication authentication) {
		if (!flags.isEnabled(Flag.QUIZ_DUEL, authentication)) {
			throw new DuelException("feature_off", 404, "Quiz duels are not available");
		}
	}

	private boolean launchedToMembers() {
		Audience audience = flags.audienceOf(Flag.QUIZ_DUEL);
		return audience == Audience.MEMBER || audience == Audience.EVERYONE;
	}

	private static Long viewerId(Authentication authentication) {
		return authentication != null && authentication.getPrincipal() instanceof SessionUser user ? user.id() : null;
	}

}
