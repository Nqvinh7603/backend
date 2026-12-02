package com.vinhnq.api.shared.security;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Component;

/** Deletes every stored session of a user (Spring Session indexes them by principal name = user id). */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class SessionTerminator {

	private final FindByIndexNameSessionRepository<? extends Session> sessions;

	public void terminateAll(long userId) {
		sessions.findByPrincipalName(SessionAuthentication.principalName(userId)).keySet().forEach(sessions::deleteById);
	}

}
