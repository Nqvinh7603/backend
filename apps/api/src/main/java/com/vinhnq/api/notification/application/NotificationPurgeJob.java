package com.vinhnq.api.notification.application;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Daily, on one replica: deletes notifications older than {@link NotificationService#KEEP}. */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class NotificationPurgeJob {

	private final NotificationService notifications;

	@Scheduled(cron = "0 35 3 * * *", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "notification-purge", lockAtMostFor = "PT10M")
	public void scheduled() {
		notifications.purge();
	}

}
