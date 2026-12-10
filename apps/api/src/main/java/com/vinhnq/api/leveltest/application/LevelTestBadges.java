package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.leveltest.persistence.LevelTestRepository;
import java.time.Instant;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Max "verified level" badge other modules show (the public profile): the level of the member's latest finished
 * attempt without anti-cheat flags, and when it finished. Only while Max is active (staff bypass included): when Max
 * ends the badge goes, the level history stays. Whether the profile is public is the caller's rule.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestBadges {

	private final LevelTestRepository attempts;

	private final LevelTestTiers tiers;

	/** @param level junior | middle | senior */
	public record VerifiedLevel(String level, Instant verifiedAt) {
	}

	@Transactional(readOnly = true)
	public Optional<VerifiedLevel> verifiedLevel(long userId) {
		if (!tiers.hasMax(userId)) {
			return Optional.empty();
		}
		return attempts.latestVerified(userId).map(v -> new VerifiedLevel(v.level().key(), v.at()));
	}

}
