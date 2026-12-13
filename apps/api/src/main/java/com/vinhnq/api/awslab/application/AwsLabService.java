package com.vinhnq.api.awslab.application;

import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.awslab.domain.AwsResult;
import com.vinhnq.api.awslab.domain.LabRun;
import com.vinhnq.api.awslab.persistence.AwsLabRepository;
import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.CodeRunException;
import com.vinhnq.api.coderun.domain.RunStatus;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * AWS labs: the member writes AWS CLI commands or a Terraform file, the run is queued for the AWS sandbox pool of the
 * code runner (one fresh emulator per run), and graded on the first read after the runner is done. Lab 1 is open to
 * every member; the others need Pro. The model solution only leaves the API for a member who passed.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AwsLabService {

	/** Learner memory budget in the sandbox (reported with the job; the container limit covers emulator + learner). */
	static final int CLI_MEMORY_MB = 384;

	static final int TERRAFORM_MEMORY_MB = 640;

	/** ETA before any AWS run finished today (spike: a short CLI lab ~10 s, Terraform ~45 s). */
	static final long DEFAULT_CLI_RUN_MS = 15_000;

	static final long DEFAULT_TERRAFORM_RUN_MS = 50_000;

	private final AwsLabCatalog catalog;

	private final AwsLabRepository runs;

	private final CodeRunService codeRuns;

	private final ProAccess pro;

	private final AwsLabProperties limits;

	public record Listed(AwsLab lab, boolean locked, LabRun.Progress progress) {
	}

	/** {@code solution} only when passed; {@code lastScript} restores the editor (null: start from the starter). */
	public record Detail(AwsLab lab, boolean locked, boolean passed, String lastScript, LabRun lastRun) {
	}

	/**
	 * State of one run. {@code phase}: QUEUED (position, etaSeconds), RUNNING, DONE (result), FAILED (error).
	 */
	public record RunState(UUID id, String lab, String phase, long position, long etaSeconds, AwsResult result,
			String error, boolean solutionUnlocked) {
	}

	@Transactional(readOnly = true)
	public List<Listed> list(long userId) {
		Map<String, LabRun.Progress> progress = runs.progress(userId);
		boolean isPro = pro.isPro(userId);
		return catalog.all()
			.stream()
			.map(l -> new Listed(l, locked(l, isPro), progress.get(l.slug())))
			.toList();
	}

	@Transactional(readOnly = true)
	public Detail detail(long userId, String slug) {
		AwsLab lab = lab(slug);
		boolean locked = locked(lab, pro.isPro(userId));
		Optional<LabRun> last = runs.latest(userId, slug);
		return new Detail(lab, locked, runs.passed(userId, slug), last.map(LabRun::script).orElse(null),
				last.orElse(null));
	}

	public AwsLab lab(String slug) {
		return catalog.find(slug).orElseThrow(() -> new NotFoundException("No such AWS lab"));
	}

	/** Queues the member's script: 403 {@code pro_required} on a Pro lab without Pro, 429 past the daily cap. */
	@Transactional
	public RunState run(long userId, String slug, String script) {
		AwsLab lab = lab(slug);
		if (locked(lab, pro.isPro(userId))) {
			throw ProException.proRequired();
		}
		if (script == null || script.isBlank()) {
			throw new InvalidInputException("script is empty");
		}
		if (script.getBytes(StandardCharsets.UTF_8).length > AwsLabCatalog.MAX_SCRIPT) {
			throw new InvalidInputException("script is larger than " + AwsLabCatalog.MAX_SCRIPT / 1024 + " KB");
		}
		if (runs.runsLastDay(userId) >= limits.perDay()) {
			throw new CodeRunException.RateLimited("aws_per_day",
					"At most " + limits.perDay() + " AWS lab runs per 24 hours", 3600);
		}
		boolean terraform = lab.mode() == AwsLab.Mode.TERRAFORM;
		int timeMs = (int) (terraform ? limits.terraformTimeout() : limits.cliTimeout()).toMillis();
		UUID id = codeRuns.enqueueAws(userId, "aws:" + lab.slug(), lab.mode().jobKind(), script, lab.probes(), timeMs,
				terraform ? TERRAFORM_MEMORY_MB : CLI_MEMORY_MB);
		runs.insert(id, userId, lab.slug(), script);
		return state(userId, id);
	}

	/** Grades on the first read after the runner is done (idempotent); a stored verdict is returned as is. */
	@Transactional
	public RunState state(long userId, UUID id) {
		LabRun run = runs.find(id, userId).orElseThrow(() -> new NotFoundException("No such run"));
		AwsLab lab = lab(run.lab());
		if (run.result() != null) {
			return done(run.id(), lab, run.result(), userId);
		}
		if ("FAILED".equals(run.status())) {
			return new RunState(id, lab.slug(), "FAILED", 0, 0, null, "The run failed", false);
		}
		Optional<CodeRunService.ExternalRun> job = codeRuns.externalRun(userId, id);
		if (job.isEmpty()) {
			runs.saveFailed(id);
			return new RunState(id, lab.slug(), "FAILED", 0, 0, null, "The run expired", false);
		}
		CodeRunService.ExternalRun state = job.get();
		if (state.status() == RunStatus.QUEUED) {
			CodeRunService.AwsQueue queue = codeRuns.awsQueue(id, lab.mode().jobKind(),
					lab.mode() == AwsLab.Mode.TERRAFORM ? DEFAULT_TERRAFORM_RUN_MS : DEFAULT_CLI_RUN_MS);
			return new RunState(id, lab.slug(), "QUEUED", queue.position(), queue.etaSeconds(), null, null, false);
		}
		if (state.status() == RunStatus.RUNNING) {
			return new RunState(id, lab.slug(), "RUNNING", 0, 0, null, null, false);
		}
		if (state.status() == RunStatus.FAILED || state.raw() == null) {
			runs.saveFailed(id);
			return new RunState(id, lab.slug(), "FAILED", 0, 0, null, state.error(), false);
		}
		AwsResult result = AwsGrader.grade(lab.checks(), state.raw());
		AwsLabRepository.Timing timing = runs.timing(id);
		runs.saveResult(id, result, timing.queueMs(), timing.runMs());
		return done(id, lab, result, userId);
	}

	private RunState done(UUID id, AwsLab lab, AwsResult result, long userId) {
		return new RunState(id, lab.slug(), "DONE", 0, 0, result, null, result.passed() || runs.passed(userId, lab.slug()));
	}

	/** The model answer: only for a member who passed this lab. */
	@Transactional(readOnly = true)
	public String solution(long userId, String slug) {
		AwsLab lab = lab(slug);
		if (!runs.passed(userId, slug)) {
			throw new ProException(403, "solution_locked", "Pass the lab first to see the model solution");
		}
		return lab.solution();
	}

	public record Stats(List<LabRun.Day> days, List<LabRun.LabStat> labs) {
	}

	@Transactional(readOnly = true)
	public Stats stats(int days) {
		int window = Math.max(1, Math.min(days, 90));
		return new Stats(runs.days(window), runs.labs(window));
	}

	static boolean locked(AwsLab lab, boolean isPro) {
		return lab.access() == AwsLab.Access.PRO && !isPro;
	}

}
