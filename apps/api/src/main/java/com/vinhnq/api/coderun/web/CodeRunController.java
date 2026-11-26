package com.vinhnq.api.coderun.web;

import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.GradedRun;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Runnable Java exercises: any member reads the public part of an exercise; queuing and polling runs needs Pro. */
@RestController
@Tag(name = "Code runner", description = "Java exercises run in throwaway sandbox containers")
@RequestMapping("/api/code")
class CodeRunController {

	private final CodeRunService runs;

	private final CurrentUser currentUser;

	private final ProAccess pro;

	CodeRunController(CodeRunService runs, CurrentUser currentUser, ProAccess pro) {
		this.pro = pro;
		this.runs = runs;
		this.currentUser = currentUser;
	}

	record ExerciseSummary(String slug, String title, boolean solved) {
	}

	record Example(String input, String output) {
	}

	/** Public part only: hidden tests are counted, never sent. */
	record ExerciseView(String slug, String title, String statement, String starter, List<Example> examples,
			int hiddenTests, int timeLimitMs, int memoryMb, boolean solved) {

		static ExerciseView of(Exercise e, String locale, boolean solved) {
			return new ExerciseView(e.slug(), e.title(locale), e.statement(locale), e.starter(),
					e.examples().stream().map(t -> new Example(t.input(), t.expected())).toList(), e.hidden().size(),
					e.timeLimitMs(), e.memoryMb(), solved);
		}

	}

	record RunRequest(@NotBlank @Pattern(regexp = "[a-z0-9-]{1,120}") String exercise, @NotNull RunMode mode,
			@NotNull String source) {
	}

	record RunResponse(UUID id, String exercise, RunMode mode, String status, long queuePosition, String error,
			GradedRun result) {

		static RunResponse of(CodeRunService.RunView view) {
			CodeJob job = view.job();
			// Internal failure reasons stay in the logs/DB; the client only learns that the sandbox failed.
			String error = job.error() == null ? null : "sandbox_failed";
			return new RunResponse(job.id(), job.exercise(), job.mode(), job.status().name(), view.position(), error,
					view.graded());
		}

	}

	@GetMapping("/exercises")
	List<ExerciseSummary> list(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "vi") String locale) {
		Set<String> solved = runs.solved(currentUser.of(principal).id());
		return runs.exercises().stream().map(e -> new ExerciseSummary(e.slug(), e.title(locale), solved.contains(e.slug()))).toList();
	}

	@GetMapping("/exercises/{slug}")
	ResponseEntity<ExerciseView> exercise(@AuthenticationPrincipal SessionUser principal, @PathVariable String slug,
			@RequestParam(defaultValue = "vi") String locale) {
		Exercise exercise = runs.exercise(slug);
		boolean solved = runs.solved(currentUser.of(principal).id()).contains(slug);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ExerciseView.of(exercise, locale, solved));
	}

	@Operation(summary = "Queue a run (RUN = examples, SUBMIT = all tests); 429 + Retry-After over the limits")
	@PostMapping("/runs")
	ResponseEntity<RunResponse> submit(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody RunRequest body) {
		pro.requirePro(principal); // running code is part of Pro (403 pro_required); reading the exercise is not
		long userId = currentUser.of(principal).id();
		CodeJob job = runs.submit(userId, body.exercise(), body.mode(), body.source());
		return ResponseEntity.accepted()
			.location(URI.create("/api/code/runs/" + job.id()))
			.body(RunResponse.of(runs.get(userId, job.id())));
	}

	@GetMapping("/runs/{id}")
	ResponseEntity<RunResponse> run(@AuthenticationPrincipal SessionUser principal, @PathVariable UUID id) {
		pro.requirePro(principal);
		RunResponse response = RunResponse.of(runs.get(currentUser.of(principal).id(), id));
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(response);
	}

}
