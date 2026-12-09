package com.vinhnq.api.rbac.domain;

import java.util.Arrays;
import java.util.Optional;

/**
 * The permission catalogue, derived from the admin endpoints: each one is checked by
 * {@code @PreAuthorize("hasAuthority('PERM_<key>')")} somewhere, so the UI can grant only what code checks. Seeded into
 * the {@code permission} table by Flyway (V5 and later; a test keeps both equal).
 * <p>
 * {@code area} groups the role × permission matrix. {@code ownerOnly}: never granted to a role other than OWNER
 * (acting as a member, reading a member's private activity), whatever the screen sends.
 */
public enum Permission {

	USERS_READ("users.read", Area.PEOPLE, "List and view users"),
	USERS_MANAGE("users.manage", Area.PEOPLE, "Enable or disable users"),
	USERS_DETAIL("users.detail", Area.PEOPLE, "Read one member's private activity summary", true),
	USERS_IMPERSONATE("users.impersonate", Area.PEOPLE, "Sign in as a member (support)", true),
	ANALYTICS_READ("analytics.read", Area.PEOPLE, "Read activity, sources, funnel, referrals and level-test boards"),
	ORDERS_VIEW("orders.view", Area.ORDERS, "See orders, Pro requests, transfers and alerts"),
	MEMBERS_APPROVE("members.approve", Area.ORDERS, "Approve Pro requests, grant or revoke Pro, confirm payments"),
	PLANS_MANAGE("plans.manage", Area.ORDERS, "Change plans, the launch promo, vouchers and gift codes"),
	CONTRIBUTIONS_REVIEW("contributions.review", Area.CONTENT, "Review reader contributions"),
	COMMENTS_MODERATE("comments.moderate", Area.CONTENT, "Review reported comments and ban commenters"),
	CONTENT_MANAGE("content.manage", Area.CONTENT, "Publish, hide or feature posts and questions"),
	CONTENT_EDIT("content.edit", Area.CONTENT, "Edit content (reserved)"),
	NEWSLETTER_SEND("newsletter.send", Area.EMAIL, "Email subscribers about new posts"),
	ROLES_ASSIGN("roles.assign", Area.ACCESS, "Assign roles to users"),
	ROLES_MANAGE("roles.manage", Area.ACCESS, "Create, edit and delete custom roles"),
	INVITES_MANAGE("invites.manage", Area.ACCESS, "Create, list and revoke invites"),
	FEATURES_MANAGE("features.manage", Area.ACCESS, "Choose who sees each unreleased feature and launch it"),
	MENU_MANAGE("menu.manage", Area.ACCESS, "Order, hide and badge the items of the sidebar menu"),
	AUDIT_READ("audit.read", Area.ACCESS, "Read the audit log"),
	SETTINGS_MANAGE("settings.manage", Area.SYSTEM, "Change site settings");

	/** Spring Security authority prefix: {@code PERM_users.read}. */
	public static final String AUTHORITY_PREFIX = "PERM_";

	/** Groups of the role × permission matrix, in display order. */
	public enum Area {

		PEOPLE, ORDERS, CONTENT, EMAIL, ACCESS, SYSTEM

	}

	private final String key;

	private final Area area;

	private final String description;

	private final boolean ownerOnly;

	Permission(String key, Area area, String description) {
		this(key, area, description, false);
	}

	Permission(String key, Area area, String description, boolean ownerOnly) {
		this.key = key;
		this.area = area;
		this.description = description;
		this.ownerOnly = ownerOnly;
	}

	public String key() {
		return key;
	}

	public Area area() {
		return area;
	}

	public String description() {
		return description;
	}

	public boolean ownerOnly() {
		return ownerOnly;
	}

	public String authority() {
		return AUTHORITY_PREFIX + key;
	}

	public static Optional<Permission> fromKey(String key) {
		return Arrays.stream(values()).filter(p -> p.key.equals(key)).findFirst();
	}

}
