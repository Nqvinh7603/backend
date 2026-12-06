package com.vinhnq.api.referral.application;

import com.vinhnq.api.referral.application.ReferralService.Outcome;
import com.vinhnq.api.referral.persistence.ReferralRepository.PendingRef;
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
 * Every 15 minutes, on one replica: walk the pending referrals (keyset pages by id) and settle each in its own
 * transaction, so pay the friends who studied enough and expire the ones whose window passed. Each referral is settled
 * under its row lock, so an overlapping run or a verification event at the same time pays once.
 */
@Slf4j
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReferralJob {

	static final int PAGE = 200;

	private final ReferralService referrals;

	@Scheduled(cron = "${app.referral.cron:0 */15 * * * *}")
	@SchedulerLock(name = "referral-activation", lockAtMostFor = "PT10M")
	public void scheduled() {
		run(Instant.now());
	}

	/** @return what happened to each pending referral this run */
	public Map<Outcome, Integer> run(Instant now) {
		Map<Outcome, Integer> counts = new EnumMap<>(Outcome.class);
		long after = 0;
		List<PendingRef> page;
		do {
			page = referrals.pendingAfter(after, PAGE);
			for (PendingRef ref : page) {
				after = ref.id();
				try {
					counts.merge(referrals.settle(ref.referredUserId(), now), 1, Integer::sum);
				}
				catch (RuntimeException ex) {
					log.warn("referral {} not settled", ref.id(), ex);
				}
			}
		}
		while (page.size() == PAGE);
		if (counts.containsKey(Outcome.REWARDED) || counts.containsKey(Outcome.EXPIRED)) {
			log.info("referral job: {}", counts);
		}
		return counts;
	}

}
