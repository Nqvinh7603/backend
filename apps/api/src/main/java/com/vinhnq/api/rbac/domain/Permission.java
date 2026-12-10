package com.vinhnq.api.rbac.domain;

import java.util.Arrays;
import java.util.Optional;

/** The permission catalogue; seeded into the {@code permission} table by Flyway V5 and later (a test keeps both equal). */
public enum Permission {

	USERS_READ("users.read", "List and view users"),
	USERS_MANAGE("users.manage", "Enable or disable users"),
	ROLES_ASSIGN("roles.assign", "Assign roles to users"),
	ROLES_MANAGE("roles.manage", "Create, edit and delete custom roles"),
	INVITES_MANAGE("invites.manage", "Create, list and revoke invites"),
	CONTRIBUTIONS_REVIEW("contributions.review", "Review reader contributions"),
	SETTINGS_MANAGE("settings.manage", "Change site settings"),
	AUDIT_READ("audit.read", "Read the audit log"),
	CONTENT_EDIT("content.edit", "Edit content (reserved)"),
	ANALYTICS_READ("analytics.read", "Read analytics (reserved)"),
	NEWSLETTER_SEND("newsletter.send", "Email subscribers about new posts"),
	COMMENTS_MODERATE("comments.moderate", "Review reported comments and ban commenters"),
	CONTENT_MANAGE("content.manage", "Publish, hide or feature posts and questions"),
	MEMBERS_APPROVE("members.approve", "Approve Pro requests, grant or revoke Pro, confirm payments"),
	FEATURES_MANAGE("features.manage", "Choose who sees each unreleased feature and launch it"),
	MENU_MANAGE("menu.manage", "Order, hide and badge the items of the sidebar menu");

	/** Spring Security authority prefix: {@code PERM_users.read}. */
	public static final String AUTHORITY_PREFIX = "PERM_";

	private final String key;

	private final String description;

	Permission(String key, String description) {
		this.key = key;
		this.description = description;
	}

	public String key() {
		return key;
	}

	public String description() {
		return description;
	}

	public String authority() {
		return AUTHORITY_PREFIX + key;
	}

	public static Optional<Permission> fromKey(String key) {
		return Arrays.stream(values()).filter(p -> p.key.equals(key)).findFirst();
	}

}
