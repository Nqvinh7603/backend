package com.vinhnq.api.shared.security;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Client address for rate limiting. Production traffic only arrives through the Cloudflare Tunnel, which sets
 * {@code CF-Connecting-IP} (overwriting any client value); the Next.js proxy forwards it. Elsewhere: socket address.
 */
public final class ClientIp {

	private ClientIp() {
	}

	public static String of(HttpServletRequest request) {
		String cloudflare = request.getHeader("CF-Connecting-IP");
		return cloudflare != null && !cloudflare.isBlank() ? cloudflare.strip() : request.getRemoteAddr();
	}

}
