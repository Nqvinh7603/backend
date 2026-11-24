package com.vinhnq.api.user.application;

import com.vinhnq.api.rbac.application.ActorProvider;
import com.vinhnq.api.rbac.domain.Actor;
import org.springframework.stereotype.Component;

@Component
class UserActorProvider implements ActorProvider {

	private final UserService users;

	UserActorProvider(UserService users) {
		this.users = users;
	}

	@Override
	public Actor actorOf(long userId) {
		return users.actorOf(users.requireById(userId));
	}

}
