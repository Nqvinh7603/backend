package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.LaunchBonus;
import java.time.Duration;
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

	private final OrderReminders orderReminders;

	@Scheduled(cron = "${app.pro.expire-cron:0 */10 * * * *}")
	@SchedulerLock(name = "pro-orders-expire", lockAtMostFor = "PT5M")
	public void expireOrders() {
		payments.expireDue();
	}

	/** Reminder for unpaid orders before they expire (OrderReminders decides who and when). */
	@Scheduled(cron = "${app.pro.order-reminder-cron:0 */10 * * * *}")
	@SchedulerLock(name = "pro-order-reminders", lockAtMostFor = "PT5M")
	public void orderReminders() {
		orderReminders.run();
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

	/** Launch-week bonus for orders confirmed without it; a no-op once the week is a week behind. */
	@Scheduled(cron = "${app.pro.launch-bonus-cron:0 3/10 * * * *}")
	@SchedulerLock(name = "pro-launch-bonus", lockAtMostFor = "PT5M")
	public void launchBonus() {
		if (payments.now().isBefore(LaunchBonus.UNTIL.plus(Duration.ofDays(7)))) {
			payments.backfillLaunchBonus();
		}
	}

	@Scheduled(cron = "${app.pro.digest-cron:0 5 * * * *}")
	@SchedulerLock(name = "pro-admin-digest", lockAtMostFor = "PT10M")
	public void digest() {
		notices.sendDigest();
	}

}
