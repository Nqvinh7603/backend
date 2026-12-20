package com.vinhnq.api.shared.domain;

/**
 * Browser page navigation vs prefetch/RSC/API probes. Mirrors {@code isHumanNavigation} in the web proxy
 * ({@code features/acquisition/source.ts}); not a security boundary.
 */
public final class HumanNavigation {

	private HumanNavigation() {
	}

	public static boolean isHuman(String userAgent, String accept, String secFetchDest, String purpose,
			String secPurpose, String rsc) {
		if (BotUserAgent.isBot(userAgent)) {
			return false;
		}
		if ("prefetch".equalsIgnoreCase(purpose) || (secPurpose != null && secPurpose.toLowerCase().contains("prefetch"))) {
			return false;
		}
		if (rsc != null && !rsc.isBlank()) {
			return false;
		}
		if (secFetchDest != null && !secFetchDest.isBlank()) {
			return "document".equalsIgnoreCase(secFetchDest);
		}
		return accept != null && accept.contains("text/html");
	}

}
