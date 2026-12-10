package com.vinhnq.api.pro.application;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.user.application.UserService;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Who may see and buy notebooks: the {@link Flag#NOTEBOOK} feature flag (owner-only until launch, set in
 * /admin/access; {@code NOTEBOOK_PUBLIC=true} still pins it open). For everyone else notebook plans do not exist (404 /
 * unknown plan).
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class NotebookAccess {

	private final UserService users;

	private final FeatureFlags flags;

	/** Launched: everyone (guests included) sees the catalog. */
	public boolean launched() {
		return flags.isOpenToEveryone(Flag.NOTEBOOK);
	}

	/** May this member see the catalog and order a notebook? */
	public boolean visibleTo(long userId) {
		return flags.isEnabledFor(Flag.NOTEBOOK, userId);
	}

	/** The owner (OWNER_EMAILS) has every notebook without buying it. */
	public boolean isOwner(long userId) {
		return users.actorOf(users.requireById(userId)).isOwner();
	}

}
