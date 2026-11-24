package com.vinhnq.api.shared.security;

import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Component;

/** Deletes every stored session of a principal (Spring Session indexes them by principal name). */
@Component
public class SessionTerminator {

	private final FindByIndexNameSessionRepository<? extends Session> sessions;

	SessionTerminator(FindByIndexNameSessionRepository<? extends Session> sessions) {
		this.sessions = sessions;
	}

	public void terminateAll(String principalName) {
		sessions.findByPrincipalName(principalName).keySet().forEach(sessions::deleteById);
	}

}
