package com.vinhnq.api.credentials.application;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Hourly: drop login attempts older than a day and long-expired email tokens. */
@Component
class CredentialHousekeeping {

	private final CredentialService credentials;

	CredentialHousekeeping(CredentialService credentials) {
		this.credentials = credentials;
	}

	@Scheduled(cron = "0 7 * * * *")
	void purge() {
		credentials.purgeExpired();
	}

}
