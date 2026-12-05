package com.vinhnq.api.pro.application;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Pro background jobs, each on one replica (ShedLock). */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ProHousekeeping {

	private final PaymentService payments;

	private final ViewService views;

	private final ProNotices notices;

	private final TrialService trials;

	@Scheduled(cron = "${app.pro.expire-cron:0 */10 * * * *}")
	@SchedulerLock(name = "pro-orders-expire", lockAtMostFor = "PT5M")
	public void expireOrders() {
		payments.expireDue();
	}

	@Scheduled(cron = "${app.pro.retention-cron:0 17 3 * * *}")
	@SchedulerLock(name = "pro-views-retention", lockAtMostFor = "PT10M")
	public void purgeViews() {
		views.purgeOld();
		trials.purgeOld();
		payments.purgeVoucherChecks();
	}

	@Scheduled(cron = "${app.pro.expiring-cron:0 0 9 * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "pro-expiring-notices", lockAtMostFor = "PT10M")
	public void expiringNotices() {
		notices.sendExpiring();
	}

	@Scheduled(cron = "${app.pro.digest-cron:0 5 * * * *}")
	@SchedulerLock(name = "pro-admin-digest", lockAtMostFor = "PT10M")
	public void digest() {
		notices.sendDigest();
	}

}
