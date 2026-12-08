package com.vinhnq.api.presence.web;

import com.vinhnq.api.presence.application.PresenceService;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Presence", description = "\"Online now\": heartbeat from the signed-in web app and the public online count")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class PresenceController {

	static final String HEARTBEAT_PATH = "/api/me/presence";

	static final String ONLINE_PATH = "/api/presence/online";

	private final PresenceService presence;

	/** @param count members online in the last 2 minutes */
	record Online(long count) {
	}

	@Operation(summary = "Heartbeat while the tab is visible (always 204; stored at most once a minute)")
	@PostMapping(HEARTBEAT_PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void heartbeat(@AuthenticationPrincipal SessionUser principal) {
		presence.heartbeat(principal.id(), Instant.now());
	}

	@Operation(summary = "Members online now (count only, the same for everyone, cached ~60 s)")
	@GetMapping(ONLINE_PATH)
	Online online(HttpServletResponse response) {
		HttpCaching.publicFor(response, Duration.ofSeconds(30));
		return new Online(presence.cachedCountOnline());
	}

}
