package com.vinhnq.api.activation.domain;

import java.util.Set;

/**
 * A click on the Discord invite (08/12/2026). The site links to {@code /api/go/discord?from=<surface>}, which counts
 * the click ({@link FunnelEvent#COMMUNITY_CLICKED}, detail = the surface) and redirects to {@link #DISCORD_INVITE}.
 */
public final class CommunityClick {

	/** Same invite as the web ({@code lib/community.ts}) and the Pro mails ({@code proDiscord.join}). */
	public static final String DISCORD_INVITE = "https://discord.gg/SxdnzMqgVD";

	private static final Set<String> SURFACES = Set.of("footer", "home", "pro", "fab", "sidebar", "mentor");

	private CommunityClick() {
	}

	/** @return footer | home | pro | fab (floating button) | sidebar | mentor, or {@code other} for anything else (missing, misspelled, made up) */
	public static String surface(String from) {
		return from != null && SURFACES.contains(from) ? from : "other";
	}

}
