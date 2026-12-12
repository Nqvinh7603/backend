package com.vinhnq.api.realtime.web;

import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.realtime.SseHub;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.net.URI;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Server-Sent Events for the signed-in user. SSE rather than WebSocket: every push is server → browser, it is plain
 * HTTP (session cookie, Spring Security and the Next.js {@code /api} rewrite apply unchanged, no upgrade through
 * Cloudflare Tunnel + Traefik), and EventSource reconnects by itself. 204 while realtime is off (REDIS_URL unset):
 * EventSource stops retrying on 204 and pages keep polling.
 * <p>
 * Same-site only: a cross-site Origin / Sec-Fetch-Site is refused (the SameSite=Lax cookie already keeps it out of
 * cross-site subresource requests; this is belt and braces). The response says {@code no-transform} so the Next.js
 * proxy never gzips (and so buffers) the stream.
 */
@RestController
@Tag(name = "Live events", description = "Server-Sent Events stream of the signed-in user (payments, Pro, staff toasts)")
class LiveStreamController {

	static final String PATH = "/api/events/stream";

	private final SseHub hub;

	private final String siteOrigin;

	LiveStreamController(ObjectProvider<SseHub> hub, AppProperties app) {
		this.hub = hub.getIfAvailable();
		this.siteOrigin = origin(app.baseUrl());
	}

	@Operation(summary = "Open the live event stream (text/event-stream); 204 when realtime is off")
	@GetMapping(path = PATH, produces = { MediaType.TEXT_EVENT_STREAM_VALUE, MediaType.ALL_VALUE })
	ResponseEntity<SseEmitter> stream(@AuthenticationPrincipal SessionUser principal, Authentication authentication,
			HttpServletRequest request, HttpServletResponse response) {
		if (hub == null) {
			return ResponseEntity.noContent().build();
		}
		String origin = request.getHeader(HttpHeaders.ORIGIN);
		if ((origin != null && !origin.equalsIgnoreCase(siteOrigin))
				|| "cross-site".equalsIgnoreCase(request.getHeader("Sec-Fetch-Site"))) {
			throw new ForbiddenException("Cross-site live stream refused");
		}
		Set<String> permissions = authentication.getAuthorities()
			.stream()
			.map(GrantedAuthority::getAuthority)
			.filter(a -> a.startsWith(Permission.AUTHORITY_PREFIX))
			.map(a -> a.substring(Permission.AUTHORITY_PREFIX.length()))
			.collect(Collectors.toSet());
		SseEmitter emitter = hub.open(principal.id(), permissions);
		return ResponseEntity.ok()
			.header(HttpHeaders.CACHE_CONTROL, "no-cache, no-transform")
			.header("X-Accel-Buffering", "no")
			.contentType(MediaType.TEXT_EVENT_STREAM)
			.body(emitter);
	}

	private static String origin(String baseUrl) {
		URI uri = URI.create(baseUrl);
		return uri.getScheme() + "://" + uri.getRawAuthority();
	}

}
