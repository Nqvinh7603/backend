package com.vinhnq.api.presence.application;

import com.vinhnq.api.presence.persistence.PresenceRepository;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Online now", Messenger-style, without WebSocket: the signed-in web app sends a heartbeat about every 60 s while the
 * tab is visible. Online = last heartbeat within {@link #ONLINE_WINDOW}; at most one write per user per
 * {@link #THROTTLE}. The owner acting as a member writes nothing, like every other metric.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PresenceService {

	/** The admin people table uses the same window in SQL ({@code interval '2 minutes'}). */
	public static final Duration ONLINE_WINDOW = Duration.ofMinutes(2);

	/**
	 * Slightly under the web's 60 s heartbeat: with exactly 60 s, a beat arriving a hair early would be dropped and the
	 * stored time could lag ~120 s, flickering at the edge of the 2-minute window. Still at most one write a minute in
	 * practice (one per heartbeat).
	 */
	public static final Duration THROTTLE = Duration.ofSeconds(50);

	public static final String ONLINE_CACHE = "presence-online";

	/** What happened to one heartbeat (for tests; the endpoint always answers 204). */
	public enum Outcome {

		RECORDED, THROTTLED, IMPERSONATED

	}

	private final PresenceRepository presence;

	@Transactional
	public Outcome heartbeat(long userId, Instant now) {
		if (Impersonation.active()) {
			return Outcome.IMPERSONATED;
		}
		return presence.touch(userId, now, THROTTLE) ? Outcome.RECORDED : Outcome.THROTTLED;
	}

	/** Members online at {@code now}: a number only, nothing per user. */
	@Transactional(readOnly = true)
	public long countOnline(Instant now) {
		return presence.countMembersSince(now.minus(ONLINE_WINDOW));
	}

	/** The public figure ("N people studying now"): cached ≤ 60 s, so one count per minute per instance. */
	@Cacheable(cacheNames = ONLINE_CACHE, key = "'members'")
	public long cachedCountOnline() {
		return countOnline(Instant.now());
	}

}
