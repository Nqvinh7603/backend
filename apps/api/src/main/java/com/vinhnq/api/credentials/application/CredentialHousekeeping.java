package com.vinhnq.api.credentials.application;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Hourly, on one replica: drop login attempts older than a day and long-expired email tokens. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CredentialHousekeeping {

	private final CredentialService credentials;

	@Scheduled(cron = "0 7 * * * *")
	@SchedulerLock(name = "credentials-purge", lockAtMostFor = "PT10M")
	public void purge() {
		credentials.purgeExpired();
	}

}
