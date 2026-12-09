package com.vinhnq.api.access.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.FeatureFlag;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.rbac.application.ActorProvider;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Admin: features", description = "Who sees each unreleased feature")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminFeatureController {

	private final FeatureFlags flags;

	private final ActorProvider actors;

	@GetMapping("/api/admin/features")
	@PreAuthorize("hasAuthority('PERM_features.manage')")
	List<FlagResponse> list() {
		return flags.list().stream().map(FlagResponse::from).toList();
	}

	@Operation(summary = "Set who sees a feature; 409 while an env switch pins it")
	@PutMapping("/api/admin/features/{key}")
	@PreAuthorize("hasAuthority('PERM_features.manage')")
	FlagResponse change(@AuthenticationPrincipal SessionUser principal, @PathVariable String key,
			@Valid @RequestBody ChangeRequest body) {
		Flag flag = Flag.fromKey(key).orElseThrow(() -> new NotFoundException("No feature " + key));
		return FlagResponse.from(flags.change(actors.actorOf(principal.id()), flag, body.audience(), body.note()));
	}

	record ChangeRequest(@NotNull Audience audience, @Size(max = 500) String note) {
	}

	/**
	 * {@code audience}: who sees it now; {@code stored}: the table's value; {@code pinnedBy}: the env variable that
	 * pins it (null when the table decides).
	 */
	record FlagResponse(String key, Audience audience, Audience stored, Audience launchAudience,
			List<Audience> audiences, String pinnedBy, String note, String updatedBy, Instant updatedAt) {

		static FlagResponse from(FeatureFlag f) {
			Flag flag = f.flag();
			return new FlagResponse(flag.key(), f.audience(), f.stored(), flag.launchAudience(),
					flag.audiences().stream().sorted().toList(),
					f.pinnedByEnv() ? flag.envVariable().orElse(null) : null, f.note(), f.updatedByEmail(),
					f.updatedAt());
		}

	}

}
