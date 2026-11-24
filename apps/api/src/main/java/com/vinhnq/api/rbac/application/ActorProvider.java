package com.vinhnq.api.rbac.application;

import com.vinhnq.api.rbac.domain.Actor;

/** Port implemented by the user feature (keeps rbac free of a dependency on user). */
public interface ActorProvider {

	Actor actorOf(long userId);

}
