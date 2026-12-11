package com.vinhnq.api.access.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Which features are launched, for the web proxy deciding what a guest gets (a guest has no session, so no flags from
 * {@code /api/auth/session}): a page launched for everyone is served, a page launched for members sends the guest to
 * sign in, anything else stays a 404. Only launched flags are listed, so an unreleased feature is never named. The
 * answer is the same for every visitor, so it is public and cached for a minute (like {@code /api/level-test/enabled}).
 */
@RestController
@Tag(name = "Features", description = "Launched features")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class LaunchedFeaturesController {

	private static final Duration MAX_AGE = Duration.ofMinutes(1);

	private final FeatureFlags flags;

	/** {@code everyone}: guests too. {@code members}: every signed-in member (so it includes {@code everyone}). */
	record LaunchedResponse(List<String> everyone, List<String> members) {
	}

	@Operation(summary = "Features launched for everyone / for every member (client keys, e.g. notebook, reviewPr)")
	@GetMapping("/api/features/launched")
	LaunchedResponse launched(HttpServletResponse response) {
		HttpCaching.publicFor(response, MAX_AGE);
		return new LaunchedResponse(keys(Set.of(Audience.EVERYONE)), keys(Set.of(Audience.MEMBER, Audience.EVERYONE)));
	}

	private List<String> keys(Set<Audience> audiences) {
		return Arrays.stream(Flag.values())
			.filter(flag -> audiences.contains(flags.audienceOf(flag)))
			.map(Flag::clientKey)
			.toList();
	}

}
