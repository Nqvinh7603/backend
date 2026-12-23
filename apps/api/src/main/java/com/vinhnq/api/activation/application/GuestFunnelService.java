package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.shared.domain.ReaderAgent;
import com.vinhnq.api.shared.ratelimit.RateLimiter;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Counts what guests do without an account: the quick level test (22/12/2026) and the "Christmas Eve on call" game
 * (24/12/2026), each started, finished and shared, the study plan made from a job ad (23/12/2026: read, saved,
 * shared), and the Mentor 1:1 page (23/12/2026: opened, request sent). Same protection as the landing beacon: bots by
 * User-Agent are dropped, one address is rate-limited, and a guest counts once per event, detail and Vietnam day (at
 * most {@value #IP_DAILY_CAP} rows per address, event and day). Only a keyed day hash of the address is stored.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class GuestFunnelService {

	/** One run sends three events, so this allows ten runs (test and game together) an hour from one address. */
	static final RateLimiter.Limit LIMIT = new RateLimiter.Limit("guest-funnel", 30, Duration.ofHours(1));

	static final int IP_DAILY_CAP = 20;

	/** The only details kept, by event; anything else is stored empty. */
	private static final Map<FunnelEvent, Set<String>> DETAILS = Map.of(FunnelEvent.QUICK_TEST_FINISHED,
			Set.of("junior", "middle"), FunnelEvent.JD_READ, Set.of("junior", "middle", "senior"));

	private final FunnelService funnel;

	private final RateLimiter rateLimiter;

	/** @return true when a new row was written (false: unknown event, bot, repeat or limit) */
	public boolean record(String event, String detail, String ip, String userAgent) {
		FunnelEvent known = FunnelEvent.fromKey(event).filter(FunnelEvent::fromGuestBrowser).orElse(null);
		if (known == null || !ReaderAgent.isReader(userAgent)) {
			return false;
		}
		String address = ip == null || ip.isBlank() ? "none" : ip.strip();
		if (!rateLimiter.take(LIMIT, address, true).allowed()) {
			return false;
		}
		String kept = detail != null && DETAILS.getOrDefault(known, Set.of()).contains(detail) ? detail : "";
		return funnel.recordGuest(address, userAgent, known, kept, IP_DAILY_CAP);
	}

}
