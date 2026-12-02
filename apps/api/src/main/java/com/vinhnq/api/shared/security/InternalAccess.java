package com.vinhnq.api.shared.security;

import com.vinhnq.api.shared.config.InternalProperties;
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
 * Who may call {@code /api/internal/**} (service-to-service calls of the web app): only a caller presenting
 * {@code X-Content-Token: <CONTENT_TOKEN>}. Network position is not trusted: public /api traffic reaches us through
 * the web container too.
 */
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
final class InternalAccess implements AuthorizationManager<RequestAuthorizationContext> {

	static final String HEADER = "X-Content-Token";

	private final InternalProperties properties;

	@Override
	public AuthorizationResult authorize(Supplier<? extends Authentication> authentication,
			RequestAuthorizationContext context) {
		String given = context.getRequest().getHeader(HEADER);
		boolean ok = properties.enabled() && given != null && MessageDigest
			.isEqual(given.getBytes(StandardCharsets.UTF_8), properties.contentToken().getBytes(StandardCharsets.UTF_8));
		return new AuthorizationDecision(ok);
	}

}
