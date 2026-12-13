package com.vinhnq.api.resultshare.web;

import com.vinhnq.api.resultshare.application.ResultShareService;
import com.vinhnq.api.resultshare.domain.ResultShare;
import com.vinhnq.api.resultshare.domain.ResultShare.Kind;
import com.vinhnq.api.shared.domain.GoneException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Shareable result cards (/s/&lt;id&gt; on the web): members create them from their own graded answer or level test;
 * anyone reads them. The public body has no user id, email or answer text, and a name only when the member opted in.
 */
@RestController
@Tag(name = "Result shares", description = "Public result cards of an AI-graded answer or a level test")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ResultShareController {

	private static final Duration PUBLIC_CACHE = Duration.ofMinutes(5);

	private final ResultShareService service;

	/**
	 * @param kind ai_grade | level_test
	 * @param session AI interview session id (ai_grade) @param position its question position (ai_grade)
	 * @param attempt level test attempt id (level_test) @param showName show "Duy N." instead of "Một bạn dev"
	 */
	record CreateBody(String kind, String session, Integer position, String attempt, Boolean showName) {
	}

	record ShareBody(String id, String kind, String lang, String displayName, Instant createdAt,
			ResultShare.AiGrade aiGrade, ResultShare.LevelResult levelTest) {

		static ShareBody of(ResultShare s) {
			return new ShareBody(s.id(), s.kind().key(), s.lang(), s.displayName(), s.createdAt(), s.aiGrade(),
					s.levelTest());
		}

	}

	/** {@code guest}: IP and user agent as the proxy saw them; hashed with a secret, never stored. */
	record ViewBody(String guest) {
	}

	@Operation(summary = "Share one of my results (201 new, 200 when already shared with the same name choice; 429 over 20 per hour)")
	@PostMapping("/api/shares")
	ResponseEntity<ShareBody> create(@AuthenticationPrincipal SessionUser principal, @RequestBody CreateBody body) {
		if (principal == null) {
			throw new NotFoundException("Not found");
		}
		if (body == null) {
			throw new InvalidInputException("kind is required");
		}
		Kind kind = switch (body.kind() == null ? "" : body.kind()) {
			case "ai_grade" -> Kind.AI_GRADE;
			case "level_test" -> Kind.LEVEL_TEST;
			default -> throw new InvalidInputException("kind is ai_grade | level_test");
		};
		ResultShareService.Created c = service.create(principal.id(),
				new ResultShareService.Source(kind, body.session(), body.position(), body.attempt()),
				Boolean.TRUE.equals(body.showName()));
		return ResponseEntity.status(c.created() ? HttpStatus.CREATED : HttpStatus.OK)
			.cacheControl(CacheControl.noStore())
			.body(ShareBody.of(c.share()));
	}

	@Operation(summary = "Public: a result card (no account data beyond the opted-in short name)")
	@GetMapping("/api/shares/{id}")
	ShareBody get(@PathVariable String id, HttpServletResponse response) {
		ResultShare share = service.find(id)
			.orElseThrow(() -> service.isDeleted(id) ? new GoneException("This card was deleted by its owner")
					: new NotFoundException("No such shared result"));
		HttpCaching.publicFor(response, PUBLIC_CACHE);
		return ShareBody.of(share);
	}

	/** {@code mine}: the signed-in member made this card (the page then offers Delete). */
	record MineBody(boolean mine) {
	}

	@Operation(summary = "Whether I made this card (false for other members, unknown or deleted cards)")
	@GetMapping("/api/shares/{id}/mine")
	ResponseEntity<MineBody> mine(@AuthenticationPrincipal SessionUser principal, @PathVariable String id) {
		boolean mine = principal != null && service.isOwner(id, principal.id());
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new MineBody(mine));
	}

	@Operation(summary = "Delete my card (204; 404 when it is not mine, unknown or already deleted). The page then says it was deleted (410)")
	@DeleteMapping("/api/shares/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser principal, @PathVariable String id) {
		if (principal == null) {
			throw new NotFoundException("No such shared result");
		}
		service.delete(id, principal.id());
	}

	@Operation(summary = "Web proxy only: a visitor opened a result card (funnel event share_viewed, detail = kind)")
	@PostMapping("/api/internal/shares/{id}/view")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void viewed(@PathVariable String id, @RequestBody ViewBody body) {
		if (body == null || body.guest() == null || body.guest().isBlank() || body.guest().length() > 600) {
			throw new InvalidInputException("guest is required");
		}
		service.viewed(id, body.guest());
	}

}
