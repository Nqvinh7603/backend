package com.vinhnq.api.aiinterview.web;

import com.vinhnq.api.aiinterview.application.AiAdminService;
import com.vinhnq.api.aiinterview.domain.AiSpend;
import com.vinhnq.api.aiinterview.domain.OttoSample;
import org.springframework.web.bind.annotation.RequestParam;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** AI spend this month vs the cap (analytics.read) and the kill switch (features.manage). */
@RestController
@RequestMapping("/api/admin/ai-interview")
@Tag(name = "AI interview", description = "Mock interview graded by Claude against SteelReed's reference answers")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminAiInterviewController {

	private final AiAdminService admin;

	private final CurrentUser currentUser;

	@GetMapping("/spend")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<SpendBody> spend(@AuthenticationPrincipal SessionUser principal) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(SpendBody.of(admin.spend(currentUser.actor(principal))));
	}

	@PutMapping("/paused")
	@PreAuthorize("hasAuthority('PERM_features.manage')")
	ResponseEntity<SpendBody> pause(@AuthenticationPrincipal SessionUser principal, @RequestBody PauseBody body) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(SpendBody.of(admin.pause(currentUser.actor(principal), body != null && body.paused())));
	}

	/** Recent "Hỏi Otto" exchanges (kept 30 days), newest first, with no account detail. */
	@GetMapping("/otto-samples")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<List<OttoSample>> ottoSamples(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "0") long before, @RequestParam(defaultValue = "30") int limit) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(admin.ottoSamples(currentUser.actor(principal), before, limit));
	}

	record PauseBody(boolean paused) {
	}

	record TopUserBody(long userId, String email, String name, int calls, BigDecimal costUsd) {
	}

	record SpendBody(LocalDate month, BigDecimal costUsd, BigDecimal capUsd, BigDecimal todayUsd,
			BigDecimal dailyCapUsd, int calls, BigDecimal averageUsd,
			int refusals, boolean paused, boolean configured, String model, List<TopUserBody> topUsers,
			AiSpend.Chat chat) {

		static SpendBody of(AiSpend s) {
			return new SpendBody(s.month(), s.costUsd(), s.capUsd(), s.todayUsd(), s.dailyCapUsd(), s.calls(), s.averageUsd(), s.refusals(),
					s.paused(), s.configured(), s.model(),
					s.topUsers()
						.stream()
						.map(u -> new TopUserBody(u.userId(), u.email(), u.name(), u.calls(), u.costUsd()))
						.toList(),
					s.chat());
		}

	}

}
