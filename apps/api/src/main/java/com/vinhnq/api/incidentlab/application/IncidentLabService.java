package com.vinhnq.api.incidentlab.application;

import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.RunStatus;
import com.vinhnq.api.incidentlab.domain.Attempt;
import com.vinhnq.api.incidentlab.domain.IncidentLab;
import com.vinhnq.api.incidentlab.domain.LabProgress;
import com.vinhnq.api.incidentlab.domain.Scoring;
import com.vinhnq.api.incidentlab.domain.SourceAssembler;
import com.vinhnq.api.incidentlab.domain.VerifyGrader;
import com.vinhnq.api.incidentlab.persistence.IncidentLabRepository;
import com.vinhnq.api.pro.application.Entitlements;
import com.vinhnq.api.pro.domain.Feature;
import com.vinhnq.api.pro.domain.FeatureAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Attempt lifecycle of an incident lab: start (or resume) → reveal hints / answer the root cause / verify fixes in
 * the sandbox (any order, any number of verifications) → resolve (needs a passing verification and an answer) or
 * abandon. Scores are computed once, when the attempt ends ({@link Scoring}).
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class IncidentLabService {

	/** Largest editable file a member may submit. */
	static final int MAX_FILE_BYTES = 32 * 1024;

	private static final SecureRandom RANDOM = new SecureRandom();

	private final IncidentLabCatalog catalog;

	private final IncidentLabRepository attempts;

	private final CodeRunService codeRuns;

	private final Entitlements entitlements;

	public record Listed(IncidentLab lab, LabProgress progress) {
	}

	public record Detail(IncidentLab lab, Attempt attempt) {
	}

	/** {@code result} is set once graded; {@code position} while queued; {@code error} when the runner failed. */
	public record Verification(UUID id, RunStatus status, long position, String error, VerifyGrader.Result result,
			Attempt attempt) {
	}

	public record Finished(IncidentLab lab, Attempt attempt, Scoring.Score score) {
	}

	@Transactional(readOnly = true)
	public List<Listed> list(long userId) {
		Map<String, LabProgress> progress = attempts.progress(userId);
		return catalog.all()
			.stream()
			.map(l -> new Listed(l, progress.getOrDefault(l.slug(), LabProgress.NONE)))
			.toList();
	}

	/**
	 * The lab and the member's active attempt, else their latest finished one (null when never tried). 403
	 * {@code max_required} when the lab is locked for them (no trial left, never started).
	 */
	@Transactional(readOnly = true)
	public Detail detail(long userId, String slug) {
		IncidentLab lab = viewable(userId, slug);
		return new Detail(lab, attempts.latest(userId, slug).orElse(null));
	}

	/** The lab, if the member may open it ({@code canUse}, spends nothing): else 403 {@code max_required}. */
	@Transactional(readOnly = true)
	public IncidentLab viewable(long userId, String slug) {
		IncidentLab lab = lab(slug);
		if (!entitlements.canUse(userId, Feature.INCIDENT_LAB, slug).allowed()) {
			throw maxRequired();
		}
		return lab;
	}

	public IncidentLab lab(String slug) {
		return catalog.find(slug).orElseThrow(() -> new NotFoundException("No such incident lab"));
	}

	/** Idempotent: a second call returns the attempt already in progress (the clock does not restart). */
	@Transactional
	public Attempt start(long userId, String slug) {
		lab(slug);
		ensureAllowed(userId, slug, true);
		return attempts.startOrResume(userId, slug);
	}

	@Transactional
	public Attempt revealHint(long userId, UUID attemptId) {
		Attempt attempt = active(userId, attemptId);
		ensureAllowed(userId, attempt.slug(), false);
		if (attempt.hintsUsed() >= IncidentLab.HINTS) {
			throw new ConflictException("Every hint is already revealed");
		}
		attempts.revealHint(attemptId);
		return reload(userId, attemptId);
	}

	/** One answer per attempt: the explanation comes back right away, so a second guess would be free. */
	@Transactional
	public Attempt answer(long userId, UUID attemptId, String option) {
		Attempt attempt = active(userId, attemptId);
		ensureAllowed(userId, attempt.slug(), false);
		IncidentLab lab = lab(attempt.slug());
		if (option == null || !lab.rootCause().has(option)) {
			throw new InvalidInputException("Unknown option");
		}
		if (attempt.answered()) {
			throw new ConflictException("The root cause is already answered for this attempt");
		}
		attempts.answer(attemptId, option, option.equals(lab.rootCause().correct()));
		return reload(userId, attemptId);
	}

	/**
	 * Queues the member's version of the editable files (missing ones = starter) plus the hidden harness, one sandbox
	 * test per check, through the code runner's queue and limits.
	 */
	@Transactional
	public UUID verify(long userId, UUID attemptId, Map<String, String> submitted) {
		Attempt attempt = active(userId, attemptId);
		IncidentLab lab = lab(attempt.slug());
		ensureAllowed(userId, lab.slug(), false);
		Map<String, String> files = new LinkedHashMap<>();
		for (Map.Entry<String, String> entry : submitted.entrySet()) {
			IncidentLab.LabFile file = lab.file(entry.getKey())
				.orElseThrow(() -> new InvalidInputException("Unknown file " + entry.getKey()));
			if (!file.editable()) {
				throw new InvalidInputException(file.path() + " is read-only");
			}
			String content = entry.getValue() == null ? "" : entry.getValue();
			if (content.getBytes(StandardCharsets.UTF_8).length > MAX_FILE_BYTES) {
				throw new InvalidInputException(file.path() + " is larger than " + MAX_FILE_BYTES / 1024 + " KB");
			}
			files.put(file.path(), content);
		}
		SourceAssembler.Assembled assembled = assemble(lab, files);
		String nonce = nonce();
		List<String> inputs = lab.checks().stream().map(c -> VerifyGrader.input(c.id(), nonce)).toList();
		UUID jobId = codeRuns.enqueue(userId, "incident:" + lab.slug(), assembled.source(), inputs, lab.timeLimitMs(),
				lab.memoryMb());
		attempts.insertRun(jobId, attemptId, nonce, files);
		return jobId;
	}

	/** Grades on the first read after the runner is done (idempotent) and marks the attempt fixed on a full pass. */
	@Transactional
	public Verification verification(long userId, UUID attemptId, UUID runId) {
		Attempt attempt = attempts.find(attemptId, userId).orElseThrow(() -> new NotFoundException("No such attempt"));
		IncidentLabRepository.Run run = attempts.run(runId, attemptId)
			.orElseThrow(() -> new NotFoundException("No such verification"));
		if (run.result() != null) {
			return new Verification(runId, RunStatus.DONE, 0, null, run.result(), attempt);
		}
		Optional<CodeRunService.ExternalRun> job = codeRuns.externalRun(userId, runId);
		if (job.isEmpty()) {
			return new Verification(runId, RunStatus.FAILED, 0, "The run expired", null, attempt);
		}
		CodeRunService.ExternalRun state = job.get();
		if (state.status() != RunStatus.DONE || state.raw() == null) {
			return new Verification(runId, state.status(), state.position(), state.error(), null, attempt);
		}
		IncidentLab lab = lab(attempt.slug());
		VerifyGrader.Result result = VerifyGrader.grade(lab.checks().stream().map(IncidentLab.Check::id).toList(),
				state.raw(), run.nonce(), assemble(lab, run.files()), lab.memoryMb());
		Attempt locked = attempts.lock(attemptId, userId).orElseThrow();
		if (attempts.saveVerdict(runId, result) && result.fixed() && locked.active()) {
			attempts.markFixed(attemptId);
		}
		return new Verification(runId, RunStatus.DONE, 0, null, result, reload(userId, attemptId));
	}

	/** Ends the attempt with its score: needs a passing verification and a root-cause answer. */
	@Transactional
	public Finished resolve(long userId, UUID attemptId) {
		Attempt attempt = active(userId, attemptId);
		if (!attempt.fixed()) {
			throw new ConflictException("Verify a fix first: every check must pass");
		}
		if (!attempt.answered()) {
			throw new ConflictException("Answer the root-cause question first");
		}
		IncidentLab lab = lab(attempt.slug());
		Scoring.Score score = Scoring.of(Boolean.TRUE.equals(attempt.rootCauseCorrect()), true,
				Duration.between(attempt.startedAt(), attempt.fixedAt()), lab.minutes(), attempt.hintsUsed());
		attempts.finish(attemptId, Attempt.Status.RESOLVED, score.total());
		return result(userId, attemptId);
	}

	/** Gives up: score 0, the postmortem and the reference fix open. */
	@Transactional
	public Finished abandon(long userId, UUID attemptId) {
		active(userId, attemptId);
		attempts.finish(attemptId, Attempt.Status.ABANDONED, 0);
		return result(userId, attemptId);
	}

	/** Score, postmortem and reference fix: only for a finished attempt (they give the answer away). */
	@Transactional(readOnly = true)
	public Finished result(long userId, UUID attemptId) {
		Attempt attempt = attempts.find(attemptId, userId).orElseThrow(() -> new NotFoundException("No such attempt"));
		if (attempt.active()) {
			throw new ConflictException("The attempt is still in progress");
		}
		IncidentLab lab = lab(attempt.slug());
		return new Finished(lab, attempt, attempt.breakdown(lab.minutes()));
	}

	/**
	 * Plan check (Pro Max, {@link Entitlements}; Free 1 trial lab, Pro 3, Max / staff all): opening a lab (detail,
	 * telemetry) is {@code canUse}; starting an attempt is the "start" of the lab (spends a trial the first time, 403
	 * {@code max_required} when locked); hints, answers and verifications re-check without spending anything, and an
	 * item only open read-only (Max ended) takes no new attempt, hint, answer or verification (its finished results stay
	 * readable). Who sees the feature at all is the {@code incident_labs} feature flag, in front of all of this.
	 */
	void ensureAllowed(long userId, String slug, boolean starting) {
		FeatureAccess access = starting ? entitlements.start(userId, Feature.INCIDENT_LAB, slug)
				: entitlements.canUse(userId, Feature.INCIDENT_LAB, slug);
		if (!access.allowed() || access.readOnly()) {
			throw maxRequired();
		}
	}

	private static ProException maxRequired() {
		return new ProException(403, "max_required", "Pro Max is required for this incident lab");
	}

	static SourceAssembler.Assembled assemble(IncidentLab lab, Map<String, String> edited) {
		List<SourceAssembler.Unit> units = new ArrayList<>();
		for (IncidentLab.LabFile file : lab.files()) {
			String content = file.editable() && edited.containsKey(file.path()) ? edited.get(file.path()) : file.content();
			units.add(new SourceAssembler.Unit(file.path(), content, false, false));
		}
		units.add(new SourceAssembler.Unit("harness/Main.java", lab.harness(), true, true));
		return SourceAssembler.assemble(units);
	}

	private Attempt active(long userId, UUID attemptId) {
		Attempt attempt = attempts.lock(attemptId, userId).orElseThrow(() -> new NotFoundException("No such attempt"));
		if (!attempt.active()) {
			throw new ConflictException("The attempt is over");
		}
		return attempt;
	}

	private Attempt reload(long userId, UUID attemptId) {
		return attempts.find(attemptId, userId).orElseThrow();
	}

	private static String nonce() {
		byte[] bytes = new byte[16];
		RANDOM.nextBytes(bytes);
		return HexFormat.of().formatHex(bytes);
	}

}
