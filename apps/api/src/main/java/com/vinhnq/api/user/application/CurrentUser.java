package com.vinhnq.api.user.application;

import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.domain.AppUser;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Resolves the session principal to our user, or to an RBAC actor. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CurrentUser {

	private final UserService users;

	public AppUser of(SessionUser principal) {
		return users.requireById(principal.id());
	}

	public Actor actor(SessionUser principal) {
		return users.actorOf(of(principal));
	}

}
