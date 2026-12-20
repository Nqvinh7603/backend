package com.vinhnq.api.newsletter.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.util.Set;

/**
 * Who a campaign goes to, on top of the fixed rule: active, verified email, consent to marketing email and no opt-out
 * (and the new-post switch for {@link CampaignType#POST}). Never anyone else.
 *
 * @param plan ALL, FREE (no Pro now) or PRO; an {@link CampaignType#OFFER} is always FREE
 * @param triedPro only members who used a Pro trial or were shown a Pro lock
 * @param signedUpWithinDays only accounts created in the last N days (1–365), or null for any
 * @param unpaidOrder only members whose Pro order of the last {@value #UNPAID_ORDER_DAYS} days expired or was cancelled
 *     and who have not paid for one since
 */
public record CampaignAudience(String plan, boolean triedPro, Integer signedUpWithinDays, Boolean unpaidOrder) {

	public static final int UNPAID_ORDER_DAYS = 30;

	private static final Set<String> PLANS = Set.of("ALL", "FREE", "PRO");

	public static final CampaignAudience EVERYONE = new CampaignAudience("ALL", false, null, false);

	public CampaignAudience {
		plan = plan == null ? "ALL" : plan.toUpperCase(java.util.Locale.ROOT);
		// Campaigns saved before 20/12/2026 have no unpaidOrder in their stored JSON: read it as false.
		unpaidOrder = Boolean.TRUE.equals(unpaidOrder);
		if (!PLANS.contains(plan)) {
			throw new InvalidInputException("audience.plan must be ALL, FREE or PRO");
		}
		if (signedUpWithinDays != null && (signedUpWithinDays < 1 || signedUpWithinDays > 365)) {
			throw new InvalidInputException("audience.signedUpWithinDays must be 1–365");
		}
	}

	public CampaignAudience(String plan, boolean triedPro, Integer signedUpWithinDays) {
		this(plan, triedPro, signedUpWithinDays, false);
	}

	/** The audience as sent for {@code type}: an offer never reaches Pro members. */
	public CampaignAudience forType(CampaignType type) {
		return type == CampaignType.OFFER && !"FREE".equals(plan) ? new CampaignAudience("FREE", triedPro,
				signedUpWithinDays, unpaidOrder) : this;
	}

}
