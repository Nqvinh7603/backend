package com.vinhnq.api.profile.application;

import com.vinhnq.api.leveltest.application.LevelTestBadges;
import com.vinhnq.api.profile.domain.ProfileException;
import com.vinhnq.api.profile.domain.ProfileOwner;
import com.vinhnq.api.profile.domain.ProfileSettings;
import com.vinhnq.api.profile.domain.PublicProfile;
import com.vinhnq.api.profile.domain.StoredStats;
import com.vinhnq.api.profile.domain.Username;
import com.vinhnq.api.profile.persistence.ProfileRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Opt-in public learning profiles, and the switch that hides a member from the (opt-out) leaderboard. Stats are computed on the server from the synced progress and cached in
 * profile_stats: reused while the progress version is unchanged and the row is younger than {@link StatsCache#TTL}
 * (the streak depends on today's date). Private or unknown profiles are indistinguishable (404).
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProfileService {

	private final ProfileRepository profiles;

	private final StatsCache cache;

	private final LevelTestBadges levelTests;

	@Transactional(readOnly = true)
	public ProfileSettings settings(long userId) {
		return profiles.settings(userId);
	}

	/**
	 * @param username null keeps the current one; going public needs a username
	 * @param leaderboardHidden null keeps the current switch; true takes the member off every board at once
	 */
	@Transactional
	public ProfileSettings update(long userId, String username, boolean isPublic, Boolean leaderboardHidden) {
		ProfileSettings current = profiles.settings(userId);
		boolean hidden = leaderboardHidden == null ? current.leaderboardHidden() : leaderboardHidden;
		String next = username == null || username.isBlank() ? current.username() : Username.validate(username);
		if (isPublic && next == null) {
			throw new ProfileException("username_required", "Pick a username before making your profile public");
		}
		if (next != null && profiles.usernameTakenByOther(next, userId)) {
			throw new ProfileException("username_taken", "This username is taken");
		}
		try {
			profiles.updateSettings(userId, next, isPublic, hidden);
		}
		catch (DataIntegrityViolationException ex) {
			throw new ProfileException("username_taken", "This username is taken");
		}
		// Going private keeps the rows: the board reads names live and shows the short name, no link, from now on.
		if (hidden) {
			profiles.removeFromLeaderboard(userId);
		}
		return profiles.settings(userId);
	}

	@Transactional
	public PublicProfile publicProfile(String rawUsername) {
		String username = rawUsername == null ? "" : rawUsername.strip().toLowerCase(java.util.Locale.ROOT);
		ProfileOwner owner = profiles.publicOwner(username).orElseThrow(() -> new NotFoundException("No profile"));
		StoredStats stats = cache.fresh(owner.userId(), Instant.now());
		// Max "verified level" badge: only on a public profile (this one), only while Max is active.
		PublicProfile.VerifiedLevel verified = levelTests.verifiedLevel(owner.userId())
			.map(v -> new PublicProfile.VerifiedLevel(v.level(), v.verifiedAt()))
			.orElse(null);
		return new PublicProfile(owner.username(), owner.name(), owner.avatarUrl(), owner.joinedAt(), stats.stats(),
				stats.computedAt(), verified);
	}

}
