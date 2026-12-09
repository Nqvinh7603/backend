package com.vinhnq.api.pro.application;

import com.vinhnq.api.user.application.UserService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The notebook launch switch ({@code app.notebook.public}, env NOTEBOOK_PUBLIC, default false), the same pattern as
 * {@code app.review-pr.public}: until it is on, only the owner sees the notebook catalog and may order a notebook; for
 * everyone else notebook plans do not exist (404 / unknown plan).
 */
@Component
public class NotebookAccess {

	private final UserService users;

	private final boolean open;

	NotebookAccess(UserService users, @Value("${app.notebook.public:false}") boolean open) {
		this.users = users;
		this.open = open;
	}

	/** Launched: everyone (guests included) sees the catalog. */
	public boolean launched() {
		return open;
	}

	/** May this member see the catalog and order a notebook (launched, or the owner)? */
	public boolean visibleTo(long userId) {
		return open || isOwner(userId);
	}

	/** The owner (OWNER_EMAILS) has every notebook without buying it. */
	public boolean isOwner(long userId) {
		return users.actorOf(users.requireById(userId)).isOwner();
	}

}
