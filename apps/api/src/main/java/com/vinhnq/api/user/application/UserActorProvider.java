package com.vinhnq.api.user.application;

import com.vinhnq.api.rbac.application.ActorProvider;
import com.vinhnq.api.rbac.domain.Actor;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class UserActorProvider implements ActorProvider {

	private final UserService users;

	@Override
	public Actor actorOf(long userId) {
		return users.actorOf(users.requireById(userId));
	}

}
