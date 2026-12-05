package com.vinhnq.api.shared.security;

import java.io.Serial;
import java.io.Serializable;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * The owner acting as a member inside one session ("switch to this user's account"). The session keeps the owner's
 * own login; this state lives in session attributes ({@link SessionImpersonation}) and, per request, the security
 * context carries the member as principal with this record attached. Ends 30 minutes after {@code startedAt}.
 */
public record Impersonation(long ownerId, long targetId, Instant startedAt) implements Serializable {

	@Serial
	private static final long serialVersionUID = 1L;

	public static final Duration TTL = Duration.ofMinutes(30);

	public Instant expiresAt() {
		return startedAt.plus(TTL);
	}

	public boolean expiredAt(Instant now) {
		return !now.isBefore(expiresAt());
	}

	/** The impersonation of the current request (thread), if the signed-in session is one. */
	public static Optional<Impersonation> current() {
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		return authentication instanceof SessionAuthentication session ? Optional.ofNullable(session.impersonation())
				: Optional.empty();
	}

	/**
	 * True while the owner acts as a member: metrics (funnel events, Pro view log, trial uses) are skipped so the
	 * owner's clicks never count as the member's activity.
	 */
	public static boolean active() {
		return current().isPresent();
	}

}
