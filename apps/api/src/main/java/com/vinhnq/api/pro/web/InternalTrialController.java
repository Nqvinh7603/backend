package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialOutcome;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Called by the web proxy (X-Content-Token, the reader's SESSION cookie forwarded) before it serves a Pro exercise
 * the web grades or shows itself: the grading data of a Pro SQL exercise ({@code sql/<slug>}) or a Pro MiniWallet
 * lab ({@code lab/<slug>}). Pro passes; a member without Pro spends one CODE trial use (the same 3 a day as running
 * Pro Java exercises; the same item again that day is free). 403 pro_required once used up, 401 without a session.
 * {@code pro_only} items never reach this endpoint for members without Pro: the proxy locks them itself, and the
 * endpoint refuses them too when told.
 */
@RestController
@Tag(name = "Internal: Pro", description = "Trial uses for the web proxy")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class InternalTrialController {

	private static final Pattern ITEM = Pattern.compile("(sql|lab)/[a-z0-9][a-z0-9-]{0,150}");

	private final ProAccess access;

	/** {@code access}: the item's access as the web sees it (pro, pro_only, max: read as pro_only); missing means pro. */
	record TrialBody(String item, String access) {
	}

	/** {@code remaining}: trial uses of the kind left today (null for Pro). */
	record Allowed(boolean allowed, boolean pro, Integer remaining) {
	}

	@Operation(summary = "Web proxy only: Pro, or spend a CODE trial use on a Pro SQL exercise / lab (403 pro_required)")
	@PostMapping("/api/internal/pro/trials")
	ResponseEntity<Allowed> use(@AuthenticationPrincipal SessionUser principal, @RequestBody TrialBody body) {
		if (principal == null) {
			throw new ProException(401, "unauthenticated", "Sign in required");
		}
		if (body == null || body.item() == null || !ITEM.matcher(body.item()).matches()) {
			throw new InvalidInputException("item must be sql/<slug> or lab/<slug>");
		}
		TrialOutcome outcome;
		if ("pro_only".equals(body.access()) || "max".equals(body.access())) {
			access.requirePro(principal);
			outcome = TrialOutcome.unlimited();
		}
		else {
			outcome = access.requireProOrTrial(principal, TrialKind.CODE, body.item());
		}
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(new Allowed(true, outcome.pro(), outcome.pro() ? null : outcome.remaining()));
	}

}
