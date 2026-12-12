package com.vinhnq.api.duel.web;

import com.vinhnq.api.duel.application.DuelService;
import com.vinhnq.api.duel.domain.DuelException;
import com.vinhnq.api.duel.domain.DuelRoom;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.security.SessionUser;
import java.net.URI;
import java.util.Map;
import java.util.Optional;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.security.core.Authentication;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * {@code /api/ws/duel?code=…}: a plain WebSocket (no STOMP: two players, a handful of message types). The upgrade
 * request goes through the normal Spring Security chain, so it needs the SESSION cookie (guests get 401). On top: the
 * Origin must be the site (cross-site WebSocket hijacking; the SameSite=Lax cookie is not sent cross-site either), and
 * the caller must hold a seat in the room. A GET upgrade changes nothing by itself, so no CSRF token is needed; every
 * change (answers) then travels on the authenticated socket.
 * <p>
 * Routing: Traefik sends {@code /api/ws/} on the public entrypoint straight to the API (infra/deploy.sh), since the
 * Next.js rewrite of {@code /api/*} does not carry WebSocket upgrades.
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSocket
class DuelSocketConfig implements WebSocketConfigurer {

	static final String PATH = "/api/ws/duel";

	private final DuelSocketHandler handler;

	private final DuelService duels;

	private final String siteOrigin;

	DuelSocketConfig(DuelSocketHandler handler, DuelService duels, AppProperties app) {
		this.handler = handler;
		this.duels = duels;
		URI base = URI.create(app.baseUrl());
		this.siteOrigin = base.getScheme() + "://" + base.getRawAuthority();
	}

	@Override
	public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
		registry.addHandler(handler, PATH).addInterceptors(new SeatCheck(duels)).setAllowedOrigins(siteOrigin);
	}

	/** Signed in and seated in the room, else the upgrade is refused (401 / 403 / 404 / 503). */
	record SeatCheck(DuelService duels) implements HandshakeInterceptor {

		@Override
		public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
				WebSocketHandler wsHandler, Map<String, Object> attributes) {
			if (!(request.getPrincipal() instanceof Authentication auth)
					|| !(auth.getPrincipal() instanceof SessionUser user)) {
				response.setStatusCode(HttpStatus.UNAUTHORIZED);
				return false;
			}
			String code = UriComponentsBuilder.fromUri(request.getURI()).build().getQueryParams().getFirst("code");
			Optional<DuelRoom> room;
			try {
				room = duels.room(code);
			}
			catch (DuelException e) {
				response.setStatusCode(HttpStatus.SERVICE_UNAVAILABLE);
				return false;
			}
			if (room.isEmpty()) {
				response.setStatusCode(HttpStatus.NOT_FOUND);
				return false;
			}
			if (!room.get().isPlayer(user.id())) {
				response.setStatusCode(HttpStatus.FORBIDDEN);
				return false;
			}
			attributes.put(DuelSocketHandler.CODE, code);
			attributes.put(DuelSocketHandler.USER, user.id());
			return true;
		}

		@Override
		public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response, WebSocketHandler wsHandler,
				Exception exception) {
		}

	}

}
