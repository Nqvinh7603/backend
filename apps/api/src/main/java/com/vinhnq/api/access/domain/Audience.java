package com.vinhnq.api.access.domain;

/**
 * Who sees a feature or a menu item. Ordered from narrowest to widest, and each audience includes every one before
 * it: OWNER ⊂ STAFF ⊂ MAX ⊂ PRO ⊂ MEMBER ⊂ EVERYONE, so the owner can always try what members will get. OFF is
 * nobody. Subscriptions (PRO, MAX) are audiences, not roles: they come from what a member paid for.
 */
public enum Audience {

	OFF, OWNER, STAFF, MAX, PRO, MEMBER, EVERYONE;

	public boolean includes(Viewer viewer) {
		return switch (this) {
			case OFF -> false;
			case OWNER -> viewer.owner();
			case STAFF -> viewer.owner() || viewer.staff();
			case MAX -> STAFF.includes(viewer) || viewer.max();
			case PRO -> MAX.includes(viewer) || viewer.pro();
			case MEMBER -> viewer.signedIn();
			case EVERYONE -> true;
		};
	}

	/** Moving to {@code next} shows the thing to more people. */
	public boolean widensTo(Audience next) {
		return next.ordinal() > ordinal();
	}

}
