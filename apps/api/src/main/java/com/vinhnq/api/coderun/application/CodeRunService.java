package com.vinhnq.api.coderun.application;

import com.vinhnq.api.coderun.domain.CodeJob;
import com.vinhnq.api.coderun.domain.CodeRunException;
import com.vinhnq.api.coderun.domain.Exercise;
import com.vinhnq.api.coderun.domain.ExerciseProgress;
import com.vinhnq.api.coderun.domain.ExerciseRunGraded;
import com.vinhnq.api.coderun.domain.GradedRun;
import com.vinhnq.api.coderun.domain.Grader;
import com.vinhnq.api.coderun.domain.NewJob;
import com.vinhnq.api.coderun.domain.RawRun;
import com.vinhnq.api.coderun.domain.RunMode;
import com.vinhnq.api.coderun.domain.RunStatus;
import com.vinhnq.api.coderun.domain.TestCase;
import com.vinhnq.api.coderun.persistence.CodeJobRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import io.micrometer.observation.annotation.Observed;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Queues runs and grades them. Every limit is checked in Postgres under a per-user advisory lock, so they hold
 * with any number of API replicas; runners on any host pick jobs up from the same table.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CodeRunService {

	/** Largest source a caller module may queue (code_job.source is capped at 64 KB in the schema). */
	public static final int MAX_EXTERNAL_SOURCE = 64 * 1024;

	private final ExerciseCatalog catalog;

	private final CodeJobRepository jobs;

	private final CodeRunProperties limits;

	private final ApplicationEventPublisher events;

	public Exercise exercise(String slug) {
		return catalog.find(slug).orElseThrow(() -> new NotFoundException("No runnable exercise " + slug));
	}

	public List<Exercise> exercises() {
		return catalog.all();
	}

	/** This member's progress keyed by exercise slug (exercises never touched are absent). */
	@Transactional(readOnly = true)
	public Map<String, ExerciseProgress> progress(long userId) {
		return jobs.progress(userId).stream().collect(Collectors.toMap(ExerciseProgress::exercise, p -> p));
	}

	@Transactional(readOnly = true)
	public ExerciseProgress progress(long userId, String slug) {
		return jobs.progress(userId, slug).orElseGet(() -> ExerciseProgress.none(slug));
	}

	/**
	 * The reference solution, only once this member solved the exercise or failed enough compiled submissions.
	 * Enforced here, not in the UI: the solution is never part of any other response.
	 */
	@Transactional(readOnly = true)
	public String solution(long userId, String slug) {
		Exercise exercise = exercise(slug);
		if (!Exercise.solutionUnlocked(progress(userId, slug))) {
			throw new CodeRunException.SolutionLocked(Exercise.SOLUTION_AFTER_FAILED_SUBMITS);
		}
		return exercise.solution();
	}

	@Transactional
	@Observed(name = "code.run.submit", contextualName = "code-run-submit")
	public CodeJob submit(long userId, String slug, RunMode mode, String source) {
		Exercise exercise = exercise(slug);
		if (source == null || source.isBlank()) {
			throw new InvalidInputException("source is empty");
		}
		if (source.getBytes(StandardCharsets.UTF_8).length > limits.maxSource().toBytes()) {
			throw new InvalidInputException("source is larger than " + limits.maxSource().toKilobytes() + " KB");
		}
		checkLimits(userId);
		List<String> inputs = exercise.testsFor(mode).stream().map(TestCase::input).toList();
		NewJob job = new NewJob(UUID.randomUUID(), userId, slug, mode, source, inputs, exercise.timeLimitMs(),
				exercise.memoryMb(), (int) limits.outputBytes().toBytes());
		jobs.insert(job);
		return jobs.find(job.id(), userId).orElseThrow();
	}

	/**
	 * Queues a job on behalf of another module (incident labs): same queue, runners and per-user / global limits as
	 * exercises, but graded by the caller from {@link #externalRun}. {@code kind} must not be an exercise slug (it is
	 * stored in code_job.exercise, e.g. {@code incident:<slug>}), so this module never grades or counts it.
	 */
	@Transactional
	public UUID enqueue(long userId, String kind, String source, List<String> inputs, int timeMs, int memoryMb) {
		return enqueue(userId, kind, source, inputs, timeMs, memoryMb, (int) limits.outputBytes().toBytes());
	}

	/** As {@link #enqueue(long, String, String, List, int, int)} with its own stdout cap (the sandbox clamps it to 256 KB). */
	@Transactional
	public UUID enqueue(long userId, String kind, String source, List<String> inputs, int timeMs, int memoryMb,
			int outputBytes) {
		if (kind == null || !kind.contains(":") || catalog.find(kind).isPresent()) {
			throw new IllegalArgumentException("kind must be namespaced, got " + kind);
		}
		if (source == null || source.getBytes(StandardCharsets.UTF_8).length > MAX_EXTERNAL_SOURCE) {
			throw new InvalidInputException("source is larger than " + MAX_EXTERNAL_SOURCE / 1024 + " KB");
		}
		checkLimits(userId);
		NewJob job = new NewJob(UUID.randomUUID(), userId, kind, RunMode.SUBMIT, source, inputs, timeMs, memoryMb,
				outputBytes);
		jobs.insert(job);
		return job.id();
	}

	/** Jobs of one {@link #enqueue} kind a member queued in the last 24 hours (for a caller's own daily quota). */
	@Transactional(readOnly = true)
	public long queuedToday(long userId, String kind) {
		return jobs.countToday(userId, kind);
	}

	/**
	 * Queues an AWS lab job ({@code kind} {@code AWS_CLI} or {@code AWS_TF}) for the AWS sandbox pool: {@code source}
	 * is the learner's script / Terraform file, {@code probes} the read-only commands the sandbox runs afterwards (graded
	 * by the caller from {@link #externalRun}), {@code timeMs} the learner's wall-clock limit. Same per-user limits as
	 * code runs (one run in flight, per minute, per day), but its own capacity check and queue cap: 503 when no runner
	 * has an AWS slot, 429 {@code queue_full} when too many AWS jobs wait.
	 */
	@Transactional
	public UUID enqueueAws(long userId, String exercise, String kind, String source, List<String> probes, int timeMs,
			int memoryMb) {
		if (!"AWS_CLI".equals(kind) && !"AWS_TF".equals(kind)) {
			throw new IllegalArgumentException("not an AWS job kind: " + kind);
		}
		if (exercise == null || !exercise.contains(":") || catalog.find(exercise).isPresent()) {
			throw new IllegalArgumentException("exercise must be namespaced, got " + exercise);
		}
		if (source == null || source.getBytes(StandardCharsets.UTF_8).length > MAX_EXTERNAL_SOURCE) {
			throw new InvalidInputException("source is larger than " + MAX_EXTERNAL_SOURCE / 1024 + " KB");
		}
		checkUserLimits(userId);
		long slots = jobs.onlineAwsSlots(limits.runnerTimeout());
		if (slots == 0) {
			throw new CodeRunException.RunnerUnavailable();
		}
		long queued = jobs.queuedAws();
		if (queued >= limits.awsMaxQueued()) {
			throw new CodeRunException.RateLimited("queue_full", "Too many AWS labs are waiting, try again shortly",
					Math.max(15, 45 * queued / slots));
		}
		NewJob job = new NewJob(UUID.randomUUID(), userId, exercise, RunMode.SUBMIT, source, probes, timeMs, memoryMb,
				(int) limits.outputBytes().toBytes(), kind);
		jobs.insert(job);
		return job.id();
	}

	/**
	 * Where a queued AWS job stands: jobs ahead of it, online AWS slots, and an estimate of the wait from the mean run
	 * time of the last day ({@code defaultRunMs} when nothing ran yet).
	 */
	public record AwsQueue(long position, long slots, long etaSeconds) {
	}

	@Transactional(readOnly = true)
	public AwsQueue awsQueue(UUID id, String kind, long defaultRunMs) {
		long position = jobs.position(id);
		long slots = Math.max(1, jobs.onlineAwsSlots(limits.runnerTimeout()));
		Long mean = jobs.averageRunMs(kind);
		long runMs = mean == null || mean <= 0 ? defaultRunMs : mean;
		// Rounds of the pool before this job starts, plus its own run.
		long rounds = position / slots + 1;
		return new AwsQueue(position, slots, Math.max(1, rounds * runMs / 1000));
	}

	/** A job queued by {@link #enqueue}: raw facts only. {@code position} is set while queued. */
	public record ExternalRun(RunStatus status, long position, RawRun raw, String error) {
	}

	@Transactional(readOnly = true)
	public Optional<ExternalRun> externalRun(long userId, UUID id) {
		return jobs.find(id, userId)
			.map(job -> new ExternalRun(job.status(), job.status() == RunStatus.QUEUED ? jobs.position(id) : 0,
					job.status() == RunStatus.DONE ? job.raw() : null, job.error()));
	}

	/** Per-user and global limits, under the per-user advisory lock (held until the transaction ends). */
	private void checkLimits(long userId) {
		checkUserLimits(userId);
		long slots = jobs.onlineSlots(limits.runnerTimeout());
		if (slots == 0) {
			throw new CodeRunException.RunnerUnavailable();
		}
		long queued = jobs.queued();
		if (queued >= limits.maxQueued()) {
			// Roughly: the queue drains at one job per slot every ~10 s.
			throw new CodeRunException.RateLimited("queue_full", "Too many runs are waiting, try again shortly",
					Math.max(5, 10 * queued / slots));
		}
	}

	/** One run in flight, per minute, per day: shared by code runs, incident labs and AWS labs. */
	private void checkUserLimits(long userId) {
		jobs.lockUser(userId);
		CodeJobRepository.Usage usage = jobs.usage(userId);
		if (usage.active() > 0) {
			throw new CodeRunException.RateLimited("busy", "Your previous run is still in progress", 2);
		}
		if (usage.lastMinute() >= limits.perMinute()) {
			throw new CodeRunException.RateLimited("per_minute", "At most " + limits.perMinute() + " runs per minute",
					secondsUntil(usage.oldestInMinute(), Duration.ofMinutes(1)));
		}
		if (usage.lastDay() >= limits.perDay()) {
			throw new CodeRunException.RateLimited("per_day", "At most " + limits.perDay() + " runs per 24 hours",
					secondsUntil(usage.oldestInDay(), Duration.ofDays(1)));
		}
	}

	public record RunView(CodeJob job, long position, GradedRun graded) {
	}

	/** Grades on first read after the runner is done (idempotent), and marks a fully passed submission solved. */
	@Transactional
	public RunView get(long userId, UUID id) {
		CodeJob job = jobs.find(id, userId).orElseThrow(() -> new NotFoundException("No run " + id));
		if (job.status() == RunStatus.QUEUED) {
			return new RunView(job, jobs.position(id), null);
		}
		if (job.status() != RunStatus.DONE || job.raw() == null) {
			return new RunView(job, 0, null);
		}
		Optional<Exercise> known = catalog.find(job.exercise());
		if (known.isEmpty()) {
			// Queued by another module (enqueue): graded there, never here.
			return new RunView(job, 0, null);
		}
		GradedRun graded = job.graded();
		if (graded == null) {
			Exercise exercise = known.get();
			graded = Grader.grade(exercise.testsFor(job.mode()), job.raw());
			if (jobs.saveGraded(id, graded)) {
				boolean submit = job.mode() == RunMode.SUBMIT;
				// Only a submission that compiled and failed a test counts towards opening the solution.
				jobs.recordGraded(userId, job.exercise(), job.mode(), submit && graded.compiled() && !graded.accepted(),
						submit && graded.accepted());
				if (submit && graded.accepted()) {
					jobs.markSolved(userId, job.exercise(), id);
				}
				// Once per run (first grading only): the daily challenge counts runs of today's exercise.
				events.publishEvent(new ExerciseRunGraded(userId, job.exercise(), job.mode(), graded.compiled(),
						graded.accepted()));
			}
		}
		return new RunView(job, 0, graded);
	}

	@Transactional
	public void housekeeping() {
		jobs.failAbandoned(limits.queueTimeout(), limits.awsQueueTimeout());
		jobs.purge(limits.retention());
	}

	private static long secondsUntil(Instant oldest, Duration window) {
		if (oldest == null) {
			return 1;
		}
		return Math.max(1, Duration.between(Instant.now(), oldest.plus(window)).toSeconds() + 1);
	}

}
