package com.vinhnq.api.coderun.web;

import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.ExerciseProgress;
import com.vinhnq.api.coderun.domain.GradedRun;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.pro.domain.TrialKind;
import com.vinhnq.api.pro.domain.TrialUsage;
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
import java.util.Map;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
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

/**
 * Runnable Java exercises: any member reads the public part of an exercise and their progress; queuing and polling
 * runs of a pro exercise needs Pro or a Pro trial use (a few distinct pro exercises per day), of a free one only a
 * session.
 */
@RestController
@Tag(name = "Code runner", description = "Java exercises run in throwaway sandbox containers")
@RequestMapping("/api/code")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CodeRunController {

	private final CodeRunService runs;

	private final CurrentUser currentUser;

	private final ProAccess pro;

	/** A member's standing on an exercise; {@code solutionUnlocked} = GET …/solution will answer. */
	record Progress(boolean solved, boolean attempted, int runs, int submits, int failedSubmits,
			int failedSubmitsToUnlock, boolean solutionUnlocked) {

		static Progress of(ExerciseProgress p) {
			return new Progress(p.solved(), p.attempted(), p.runs(), p.submits(), p.failedSubmits(),
					Exercise.SOLUTION_AFTER_FAILED_SUBMITS, Exercise.solutionUnlocked(p));
		}

	}

	record ExerciseSummary(String slug, String title, String kind, String difficulty, int minutes, String topic,
			String access, String lab, boolean solved, Progress progress) {

		static ExerciseSummary of(Exercise e, String locale, ExerciseProgress p) {
			Exercise.Meta m = e.meta();
			return new ExerciseSummary(e.slug(), e.title(locale), m.kind().key(), m.difficulty().key(), m.minutes(),
					m.topic(), m.access().key(), m.lab(), p.solved(), Progress.of(p));
		}

	}

	record Example(String input, String output) {
	}

	/**
	 * Today's Pro trial for a pro exercise and a member without Pro: {@code unlocked} = this exercise already runs today
	 * (more runs cost nothing); else the first run spends one of {@code remaining}.
	 */
	record Trial(int used, int limit, int remaining, boolean unlocked) {
	}

	/**
	 * Public part only: hidden tests are counted, never sent; the solution has its own endpoint. {@code canRun}: the
	 * member may queue runs (free exercise, Pro, or a Pro trial use left / spent on it today). {@code trial}: null
	 * unless a pro exercise is opened by a member without Pro. A {@code pro_only} exercise opened without Pro is
	 * {@link #locked}: name and numbers only.
	 */
	record ExerciseView(String slug, String title, String statement, String starter, List<Example> examples,
			int hiddenTests, int timeLimitMs, int memoryMb, boolean solved, String kind, String difficulty, int minutes,
			String topic, String access, String lab, String aiClaim, List<String> hints, Progress progress,
			boolean canRun, Trial trial) {

		static ExerciseView of(Exercise e, String locale, ExerciseProgress p, boolean canRun, Trial trial) {
			Exercise.Meta m = e.meta();
			return new ExerciseView(e.slug(), e.title(locale), e.statement(locale), e.starter(),
					e.examples().stream().map(t -> new Example(t.input(), t.expected())).toList(), e.hidden().size(),
					e.timeLimitMs(), e.memoryMb(), p.solved(), m.kind().key(), m.difficulty().key(), m.minutes(),
					m.topic(), m.access().key(), m.lab(), m.aiClaim(locale),
					m.hints().stream().map(h -> h.text(locale)).toList(), Progress.of(p), canRun, trial);
		}

		/** Same shape for older clients (IDE plugins), without anything the member would pay for. */
		static ExerciseView locked(Exercise e, String locale, ExerciseProgress p) {
			Exercise.Meta m = e.meta();
			return new ExerciseView(e.slug(), e.title(locale), "", "", List.of(), e.hidden().size(), e.timeLimitMs(),
					e.memoryMb(), p.solved(), m.kind().key(), m.difficulty().key(), m.minutes(), m.topic(),
					m.access().key(), m.lab(), null, List.of(), Progress.of(p), false, null);
		}

	}

	record Solution(String slug, String source) {
	}

	record RunRequest(@NotBlank @Pattern(regexp = "[a-z0-9-]{1,120}") String exercise, @NotNull RunMode mode,
			@NotNull String source) {
	}

	/** {@code notes}: by test index, what each failed hidden test tries (vi, en). */
	record RunResponse(UUID id, String exercise, RunMode mode, String status, long queuePosition, String error,
			GradedRun result, Map<Integer, Map<String, String>> notes) {

		static RunResponse of(CodeRunService.RunView view, Exercise exercise) {
			CodeJob job = view.job();
			// Internal failure reasons stay in the logs/DB; the client only learns that the sandbox failed.
			String error = job.error() == null ? null : "sandbox_failed";
			return new RunResponse(job.id(), job.exercise(), job.mode(), job.status().name(), view.position(), error,
					view.graded(), view.graded() == null ? Map.of() : exercise.notesOfFailed(job.mode(), view.graded()));
		}

	}

	/** Who the caller is, for the IDE plugins after sign-in (works with a session or a plugin token). */
	record SessionBody(String name, boolean pro) {
	}

	@GetMapping("/session")
	ResponseEntity<SessionBody> session(@AuthenticationPrincipal SessionUser principal) {
		var user = currentUser.of(principal);
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(new SessionBody(user.name() == null ? user.email() : user.name(), pro.isPro(user.id())));
	}

	/** The whole catalog with this member's status, from one progress query. */
	@GetMapping("/exercises")
	ResponseEntity<List<ExerciseSummary>> list(@AuthenticationPrincipal SessionUser principal,
			@RequestParam(defaultValue = "vi") String locale) {
		long userId = currentUser.of(principal).id();
		Map<String, ExerciseProgress> progress = runs.progress(userId);
		List<ExerciseSummary> list = runs.exercises()
			.stream()
			.map(e -> ExerciseSummary.of(e, locale, progress.getOrDefault(e.slug(), ExerciseProgress.none(e.slug()))))
			.toList();
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(list);
	}

	@GetMapping("/exercises/{slug}")
	ResponseEntity<ExerciseView> exercise(@AuthenticationPrincipal SessionUser principal, @PathVariable String slug,
			@RequestParam(defaultValue = "vi") String locale) {
		Exercise exercise = runs.exercise(slug);
		long userId = currentUser.of(principal).id();
		Trial trial = null;
		boolean canRun = true;
		if (exercise.meta().access() == Exercise.Access.PRO_ONLY) {
			// No trial for the hardest exercises: without Pro neither the text, the starter nor the hints leave the API.
			if (!pro.isPro(userId)) {
				return ResponseEntity.ok()
					.cacheControl(CacheControl.noStore())
					.body(ExerciseView.locked(exercise, locale, runs.progress(userId, slug)));
			}
		}
		else if (exercise.meta().access() == Exercise.Access.PRO) {
			TrialUsage usage = pro.trial(userId);
			if (usage != null) {
				boolean unlocked = pro.unlockedToday(userId, TrialKind.CODE, slug);
				TrialUsage.Count code = usage.code();
				trial = new Trial(code.used(), code.limit(), code.remaining(), unlocked);
				canRun = unlocked || code.remaining() > 0;
			}
		}
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(ExerciseView.of(exercise, locale, runs.progress(userId, slug), canRun, trial));
	}

	@Operation(summary = "Reference solution: 403 solution_locked until solved or 3 failed (compiled) submissions")
	@GetMapping("/exercises/{slug}/solution")
	ResponseEntity<Solution> solution(@AuthenticationPrincipal SessionUser principal, @PathVariable String slug) {
		String source = runs.solution(currentUser.of(principal).id(), slug);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Solution(slug, source));
	}

	@Operation(summary = "Queue a run (RUN = examples, SUBMIT = all tests); 429 + Retry-After over the limits")
	@PostMapping("/runs")
	ResponseEntity<RunResponse> submit(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody RunRequest body) {
		// Pro exercises run for Pro members, or on a Pro trial use (403 pro_required once used up); pro_only ones for
		// Pro members only (never a trial use); free ones for any member. Reading is open.
		Exercise exercise = runs.exercise(body.exercise());
		if (exercise.meta().access() == Exercise.Access.PRO_ONLY) {
			pro.requirePro(principal);
		}
		else if (exercise.meta().access() == Exercise.Access.PRO) {
			pro.requireProOrTrial(principal, TrialKind.CODE, exercise.slug());
		}
		long userId = currentUser.of(principal).id();
		CodeJob job = runs.submit(userId, body.exercise(), body.mode(), body.source());
		return ResponseEntity.accepted()
			.location(URI.create("/api/code/runs/" + job.id()))
			.body(RunResponse.of(runs.get(userId, job.id()), exercise));
	}

	@GetMapping("/runs/{id}")
	ResponseEntity<RunResponse> run(@AuthenticationPrincipal SessionUser principal, @PathVariable UUID id) {
		long userId = currentUser.of(principal).id();
		CodeRunService.RunView view = runs.get(userId, id);
		Exercise exercise = runs.exercise(view.job().exercise());
		if (exercise.meta().access() == Exercise.Access.PRO_ONLY) {
			pro.requirePro(principal);
		}
		else if (exercise.meta().access() == Exercise.Access.PRO) {
			pro.requireProOrUnlocked(principal, TrialKind.CODE, exercise.slug());
		}
		RunResponse response = RunResponse.of(view, exercise);
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(response);
	}

}
