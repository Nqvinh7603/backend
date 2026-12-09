package com.vinhnq.api.activation.application;

import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.activation.persistence.ReturnRepository;
import java.time.Instant;
import java.time.LocalDate;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Hourly, on one replica: records {@code returned_day2} for members who signed up yesterday (Vietnam day) and were
 * active again today, and purges old upsell_day rows. The funnel dedupes per member and day, so reruns add nothing.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReturnTracker {

	private final ReturnRepository returns;

	private final FunnelService funnel;

	private final UpsellService upsells;

	@Scheduled(cron = "${app.activation.return-cron:0 7 * * * *}", zone = "Asia/Ho_Chi_Minh")
	@SchedulerLock(name = "activation-returned-day2", lockAtMostFor = "PT10M")
	public void run() {
		run(Instant.now());
		upsells.purge();
	}

	/** @return members recorded by this run */
	public int run(Instant now) {
		LocalDate today = LocalDate.ofInstant(now, FunnelService.ZONE);
		Instant dayStart = today.atStartOfDay(FunnelService.ZONE).toInstant();
		Instant signupStart = today.minusDays(1).atStartOfDay(FunnelService.ZONE).toInstant();
		int recorded = 0;
		for (long userId : returns.returnedOn(today, signupStart, dayStart)) {
			if (funnel.record(userId, FunnelEvent.RETURNED_DAY2, "", now)) {
				recorded++;
			}
		}
		if (recorded > 0) {
			log.info("returned_day2 recorded for {} members", recorded);
		}
		return recorded;
	}

}
