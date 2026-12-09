package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.activation.application.FunnelService;
import com.vinhnq.api.activation.domain.FunnelEvent;
import com.vinhnq.api.leveltest.persistence.LevelTestRepository;
import com.vinhnq.api.user.application.UserService;
import java.time.Duration;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Thách bạn làm thử": a shared result link carries {@code ?ref=leveltest&by=<public id>}; the web proxy keeps the id
 * in a cookie and the first signed-in request of a NEW account (made within {@link #NEW_ACCOUNT}) credits the sharer.
 * The traffic source itself ({@code leveltest}) is the acquisition module's job, as for every {@code ?ref=}.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestReferrals {

	public static final Duration NEW_ACCOUNT = Duration.ofDays(1);

	private final LevelTestRepository attempts;

	private final UserService users;

	private final FunnelService funnel;

	/** @return true when the new account was credited to the sharer now */
	@Transactional
	public boolean credit(long userId, String sharedPublicId, Instant now) {
		boolean isNew = users.findById(userId)
			.map(u -> u.createdAt() != null && u.createdAt().isAfter(now.minus(NEW_ACCOUNT)))
			.orElse(false);
		if (!isNew) {
			return false;
		}
		return attempts.findByPublicId(sharedPublicId)
			.filter(a -> a.userId() != userId)
			.map(a -> {
				boolean added = attempts.recordReferral(userId, a.userId(), a.id(), now);
				if (added) {
					funnel.record(userId, FunnelEvent.LEVEL_TEST_SIGNUP, "shared_link", now);
				}
				return added;
			})
			.orElse(false);
	}

}
