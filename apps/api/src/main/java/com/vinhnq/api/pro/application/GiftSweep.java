package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.application.GiftCodeService.Outcome;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 5 minutes, on one replica: walk the reserved gift-code redemptions (keyset pages by id) and settle each in its
 * own transaction, so Pro unlocks soon after the member's progress synced, and holds past 7 days give their slot back.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class GiftSweep {

	static final int PAGE = 200;

	private final GiftCodeService gifts;

	@Scheduled(cron = "${app.pro.gift-cron:30 */5 * * * *}")
	@SchedulerLock(name = "pro-gift-sweep", lockAtMostFor = "PT4M")
	public void scheduled() {
		run(gifts.now());
	}

	/** @return what happened to each reserved redemption this run */
	public Map<Outcome, Integer> run(Instant now) {
		Map<Outcome, Integer> counts = new EnumMap<>(Outcome.class);
		long after = 0;
		List<Long> page;
		do {
			page = gifts.reservedAfter(after, PAGE);
			for (long id : page) {
				after = id;
				try {
					counts.merge(gifts.settle(id, now), 1, Integer::sum);
				}
				catch (RuntimeException ex) {
					log.warn("gift redemption {} not settled", id, ex);
				}
			}
		}
		while (page.size() == PAGE);
		if (counts.containsKey(Outcome.UNLOCKED) || counts.containsKey(Outcome.EXPIRED)) {
			log.info("gift sweep: {}", counts);
		}
		return counts;
	}

}
