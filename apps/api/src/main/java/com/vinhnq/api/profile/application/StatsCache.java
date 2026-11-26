package com.vinhnq.api.profile.application;

import com.vinhnq.api.profile.domain.ProfileStats;
import com.vinhnq.api.profile.domain.StatsCalculator;
import com.vinhnq.api.profile.domain.StoredStats;
import com.vinhnq.api.profile.persistence.ProfileRepository;
import com.vinhnq.api.progress.application.ProgressService;
import com.vinhnq.api.progress.domain.Progress;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import org.springframework.stereotype.Component;

/** Stats cache in profile_stats (shared by every API instance); runs inside the caller's transaction. */
@Component
class StatsCache {

	static final Duration TTL = Duration.ofMinutes(10);

	private final ProfileRepository profiles;

	private final ProgressService progress;

	private final ProgressParser parser;

	StatsCache(ProfileRepository profiles, ProgressService progress, ProgressParser parser) {
		this.profiles = profiles;
		this.progress = progress;
		this.parser = parser;
	}

	/** The cached row while the progress version is unchanged and the row is younger than {@link #TTL}. */
	StoredStats fresh(long userId, Instant now) {
		long version = progress.version(userId);
		Optional<StoredStats> cached = profiles.stats(userId);
		if (cached.isPresent() && cached.get().progressVersion() == version
				&& cached.get().computedAt().plus(TTL).isAfter(now)) {
			return cached.get();
		}
		return store(userId, progress.load(userId), now);
	}

	StoredStats store(long userId, Progress current, Instant now) {
		ProfileStats stats = StatsCalculator.compute(parser.parse(current.data()), now);
		profiles.saveStats(userId, current.version(), stats);
		return new StoredStats(stats, current.version(), now);
	}

}
