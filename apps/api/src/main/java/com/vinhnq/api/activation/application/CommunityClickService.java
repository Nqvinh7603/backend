package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.CommunityClick;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.shared.domain.ReaderAgent;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Counts a click on the Discord invite for members and guests (08/12/2026). Bots (by User-Agent) are dropped; a
 * member counts once per surface and day; a guest once per address + user agent, surface and day, capped per address
 * and day. Counting never blocks the redirect: a dropped or failed count still sends the browser to Discord.
 */
@Service
public class CommunityClickService {

	private final FunnelService funnel;

	private final int guestIpDailyCap;

	CommunityClickService(FunnelService funnel,
			@Value("${app.community.guest-ip-daily-cap:20}") int guestIpDailyCap) {
		this.funnel = funnel;
		this.guestIpDailyCap = guestIpDailyCap;
	}

	/**
	 * @param userId the signed-in member, or null for a guest
	 * @return true when a new funnel row was written (false: bot, repeat, staff, impersonation or address cap)
	 */
	public boolean click(Long userId, String from, String ip, String userAgent) {
		if (!ReaderAgent.isReader(userAgent)) {
			return false;
		}
		String surface = CommunityClick.surface(from);
		if (userId != null) {
			return funnel.record(userId, FunnelEvent.COMMUNITY_CLICKED, surface);
		}
		return funnel.recordGuest(ip == null ? "none" : ip, userAgent, FunnelEvent.COMMUNITY_CLICKED, surface,
				guestIpDailyCap);
	}

}
