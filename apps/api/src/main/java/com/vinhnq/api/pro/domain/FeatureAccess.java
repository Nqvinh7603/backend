package com.vinhnq.api.pro.domain;

/**
 * The answer of {@code Entitlements.canUse / start} for one member, feature and item.
 *
 * @param allowed the member may open the item ({@code readOnly}: only to look at what they did before)
 * @param readOnly started earlier with Max (or as staff) that has ended: the member may re-open their own work but
 * not submit new attempts; {@code start} turns it into a trial when trials are left
 * @param reason why: STAFF, MAX, STARTED (opened before as a trial, nothing spent again), TRIAL (a trial is / would be
 * spent), PAST_MAX (read-only, see above), LOCKED (Max needed, no trial left), NOT_LAUNCHED (Max is not launched yet:
 * staff only)
 * @param trialsUsed trial items of this feature the member started so far
 * @param trialsLimit trial items their tier allows (Free 1, Pro 3, 0 for projects; 0 for MAX / STAFF / NOT_LAUNCHED)
 */
public record FeatureAccess(boolean allowed, boolean readOnly, Reason reason, int trialsUsed, int trialsLimit) {

	public enum Reason {

		STAFF, MAX, STARTED, TRIAL, PAST_MAX, LOCKED, NOT_LAUNCHED

	}

	/** How the member first started the item, if they did. */
	public enum Started {

		NO, TRIAL, WITH_MAX

	}

	/**
	 * The rule, in one place. {@code staff}: Pro bypass; {@code max} / {@code pro}: the member's own tier now;
	 * {@code trialsUsed}: trial items of this feature already started.
	 */
	public static FeatureAccess decide(Feature feature, boolean launched, boolean staff, boolean max, boolean pro,
			Started started, int trialsUsed) {
		if (staff) {
			return new FeatureAccess(true, false, Reason.STAFF, trialsUsed, 0);
		}
		if (!launched) {
			return new FeatureAccess(false, false, Reason.NOT_LAUNCHED, trialsUsed, 0);
		}
		if (max) {
			return new FeatureAccess(true, false, Reason.MAX, trialsUsed, 0);
		}
		int limit = feature.trials(pro);
		boolean trialLeft = trialsUsed < limit;
		return switch (started) {
			case TRIAL -> new FeatureAccess(true, false, Reason.STARTED, trialsUsed, limit);
			case WITH_MAX -> trialLeft ? new FeatureAccess(true, false, Reason.TRIAL, trialsUsed, limit)
					: new FeatureAccess(true, true, Reason.PAST_MAX, trialsUsed, limit);
			case NO -> trialLeft ? new FeatureAccess(true, false, Reason.TRIAL, trialsUsed, limit)
					: new FeatureAccess(false, false, Reason.LOCKED, trialsUsed, limit);
		};
	}

	/** Trials left (never negative). */
	public int trialsLeft() {
		return Math.max(0, trialsLimit - trialsUsed);
	}

	/** May submit / continue (not just look). */
	public boolean canWork() {
		return allowed && !readOnly;
	}

}
