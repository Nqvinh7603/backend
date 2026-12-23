package com.vinhnq.api.studyplan.web;

import com.vinhnq.api.pro.domain.Notebook;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.studyplan.application.StudyPlanService;
import com.vinhnq.api.studyplan.domain.PlanView;
import com.vinhnq.api.studyplan.domain.StudyPlanRules;
import com.vinhnq.api.studyplan.domain.TargetLevel;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The signed-in member's interview prep plan ("Lộ trình ôn cấp tốc"); guests get 401. */
@RestController
@Tag(name = "Prep plan", description = "Day-by-day interview prep plan from existing content")
@RequestMapping(StudyPlanController.PATH)
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class StudyPlanController {

	static final String PATH = "/api/me/plan";

	private static final String SLUG = "[a-z0-9][a-z0-9-]{0,63}";

	private final StudyPlanService plans;

	private final CurrentUser currentUser;

	record NotebookPageRequest(@NotNull @Pattern(regexp = SLUG) String topic,
			@NotNull @Pattern(regexp = SLUG) String notebook, @NotNull @Pattern(regexp = SLUG) String page) {
	}

	/**
	 * {@code notebooks}: the notebook page teaching each topic (the web app's notebook catalog). {@code questions}: slugs
	 * to study in this order (the plan made from a job ad), instead of a choice by topic.
	 */
	record PlanRequest(@NotNull LocalDate interviewDate, String level,
			@Size(max = StudyPlanRules.MAX_FOCUS_TOPICS) List<@NotNull @Pattern(regexp = SLUG) String> topics,
			@Size(max = 60) List<@Valid @NotNull NotebookPageRequest> notebooks,
			@Size(max = StudyPlanRules.MAX_CHOSEN) List<@NotNull @Pattern(regexp = SLUG) String> questions) {

		StudyPlanService.Request toRequest() {
			TargetLevel target = level == null || level.isBlank() ? null : TargetLevel.parse(level);
			Map<String, String> pages = new LinkedHashMap<>();
			for (NotebookPageRequest page : notebooks == null ? List.<NotebookPageRequest>of() : notebooks) {
				if (Notebook.byId(page.notebook()).isEmpty()) {
					throw new InvalidInputException("Unknown notebook " + page.notebook());
				}
				pages.putIfAbsent(page.topic(), page.notebook() + "/" + page.page());
			}
			List<String> focus = topics == null ? List.of() : List.copyOf(new LinkedHashSet<>(topics));
			return new StudyPlanService.Request(interviewDate, target, focus, pages,
					questions == null ? List.of() : questions);
		}

	}

	record TickRequest(boolean done) {
	}

	@GetMapping
	@Operation(summary = "My prep plan (404 when none)")
	ResponseEntity<PlanView> get(@AuthenticationPrincipal SessionUser principal) {
		PlanView plan = plans.mine(currentUser.of(principal).id())
			.orElseThrow(() -> new NotFoundException("No prep plan yet"));
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(plan);
	}

	@PutMapping
	@Operation(summary = "Build (or rebuild) my prep plan up to the interview date (1-30 days away)")
	ResponseEntity<PlanView> generate(@AuthenticationPrincipal SessionUser principal,
			@Valid @RequestBody PlanRequest body) {
		PlanView plan = plans.generate(currentUser.of(principal).id(), body.toRequest());
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(plan);
	}

	@PutMapping("/items/{id}")
	@Operation(summary = "Tick (or untick) one item of my plan")
	ResponseEntity<Void> tick(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@RequestBody TickRequest body) {
		plans.tick(currentUser.of(principal).id(), id, body.done());
		return ResponseEntity.noContent().build();
	}

	@DeleteMapping
	ResponseEntity<Void> delete(@AuthenticationPrincipal SessionUser principal) {
		plans.delete(currentUser.of(principal).id());
		return ResponseEntity.noContent().build();
	}

}
