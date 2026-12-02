package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.config.ObservabilityProperties;
import jakarta.servlet.http.HttpServletRequest;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.function.Supplier;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.authorization.AuthorizationResult;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.access.intercept.RequestAuthorizationContext;

/**
 * Who may scrape /api/actuator/prometheus: a caller presenting {@code Authorization: Bearer <METRICS_TOKEN>}, or a
 * direct request from loopback / the private docker network. Public traffic always arrives through Cloudflare and
 * the Next.js proxy, which add {@code CF-Connecting-IP} / {@code X-Forwarded-For}, so it never counts as direct.
 */
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
final class MetricsAccess implements AuthorizationManager<RequestAuthorizationContext> {

	private final ObservabilityProperties properties;

	@Override
	public AuthorizationResult authorize(Supplier<? extends Authentication> authentication,
			RequestAuthorizationContext context) {
		HttpServletRequest request = context.getRequest();
		return new AuthorizationDecision(hasValidToken(request) || isDirectInternal(request));
	}

	private boolean hasValidToken(HttpServletRequest request) {
		String header = request.getHeader("Authorization");
		if (!properties.hasMetricsToken() || header == null || !header.startsWith("Bearer ")) {
			return false;
		}
		byte[] given = header.substring("Bearer ".length()).getBytes(StandardCharsets.UTF_8);
		return MessageDigest.isEqual(given, properties.metricsToken().getBytes(StandardCharsets.UTF_8));
	}

	private static boolean isDirectInternal(HttpServletRequest request) {
		if (request.getHeader("CF-Connecting-IP") != null || request.getHeader("X-Forwarded-For") != null) {
			return false;
		}
		try {
			InetAddress address = InetAddress.ofLiteral(request.getRemoteAddr());
			return address.isLoopbackAddress() || address.isSiteLocalAddress();
		}
		catch (IllegalArgumentException e) {
			return false;
		}
	}

}
