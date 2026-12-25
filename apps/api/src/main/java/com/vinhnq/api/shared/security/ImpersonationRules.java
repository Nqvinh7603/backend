package com.vinhnq.api.shared.security;

import java.util.List;
import java.util.Set;

/**
 * The deny-list while the owner acts as a member: one place, matched on every request by {@link AccountStatusFilter}
 * before authorization. Blocked requests get 403 {@code impersonation_blocked}.
 * <ul>
 * <li>Whole areas, any method (default-deny, new endpoints there are covered automatically): {@code /api/admin/**},
 * {@code /api/me/account/**} (email, password, Google link, account deletion), {@code /api/me/marketing/**}
 * (marketing consent and its prompt), {@code /api/pro/orders/**} (only {@code GET /api/pro/orders/current} is
 * read), {@code /api/pro/vouchers/**} (a voucher check would spend the member's rate limit) and {@code /api/auth/**} (only the session and Turnstile reads), so
 * no other sign-in can happen inside an impersonated session.</li>
 * <li>Writes only (reads stay allowed): IDE tokens, newsletter and mail preferences, notifications, the public profile, Pro
 * requests, gift-code redemptions, notebook orders, referrals, comments and contributions (public content under the member's name).</li>
 * </ul>
 * Everything else (progress, saves, boards, code runs, onboarding, trials) works as the member.
 */
public final class ImpersonationRules {

	/** Any method. */
	static final List<String> BLOCKED_AREAS = List.of("/api/admin", "/api/me/account", "/api/me/marketing",
			"/api/pro/orders", "/api/pro/vouchers", "/api/auth");

	/** Reads inside a blocked area that stay allowed. */
	static final Set<String> ALLOWED_READS = Set.of("/api/pro/orders/current", AuthPaths.SESSION, AuthPaths.TURNSTILE);

	/** Non-GET only. */
	static final List<String> BLOCKED_WRITES = List.of("/api/me/ide-tokens", "/api/me/preferences", "/api/me/profile",
			"/api/me/notifications",
			"/api/me/referral", "/api/referrals", "/api/newsletter", "/api/pro/requests", "/api/comments",
			"/api/contributions", "/api/payments", "/api/pro/gift", "/api/notebooks");

	/**
	 * Not member activity: the proxy's internal calls, stopping (audited as {@code impersonation.stop}) and the
	 * once-a-minute presence heartbeat (a no-op while impersonating).
	 */
	static final List<String> NOT_AUDITED = List.of("/api/internal", ImpersonationRules.STOP_PATH, "/api/me/presence");

	public static final String STOP_PATH = "/api/impersonation/stop";

	private ImpersonationRules() {
	}

	/** Only an active plain member with no permission at all: never an owner, admin, editor or custom staff role. */
	public static boolean isEligibleTarget(AccountLookup.Account account) {
		return account.active() && "MEMBER".equals(account.role()) && account.permissions().isEmpty();
	}

	/** Only an active OWNER (OWNER_EMAILS) may start or keep an impersonation. */
	public static boolean isOwner(AccountLookup.Account account) {
		return account.active() && "OWNER".equals(account.role());
	}

	public static boolean isBlocked(String method, String path) {
		if (BLOCKED_AREAS.stream().anyMatch(area -> under(path, area))) {
			return !(isRead(method) && ALLOWED_READS.contains(path));
		}
		return !isRead(method) && BLOCKED_WRITES.stream().anyMatch(area -> under(path, area));
	}

	/** Every write, and every blocked attempt, made while impersonating is logged as {@code impersonation.write}. */
	static boolean isAudited(String method, String path, boolean blocked) {
		if (NOT_AUDITED.stream().anyMatch(area -> under(path, area))) {
			return false;
		}
		return blocked || !isRead(method);
	}

	static boolean isRead(String method) {
		return "GET".equals(method) || "HEAD".equals(method) || "OPTIONS".equals(method);
	}

	private static boolean under(String path, String area) {
		return path.equals(area) || path.startsWith(area + "/");
	}

}
