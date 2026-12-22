package com.vinhnq.api.awslab.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.awslab.application.AwsLabService;
import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.awslab.domain.AwsResult;
import com.vinhnq.api.awslab.domain.LabRun;
import com.vinhnq.api.awslab.domain.Text;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "AWS lab": write AWS CLI commands or Terraform, run them against a throwaway aws-emulator, get per-check results.
 * Behind {@link Flag#AWS_LABS}: anyone else gets 404 as if the feature did not exist (guests: 401 from the security
 * chain). The probes (how a lab is graded) never leave the API; the model solution only after a pass.
 */
@RestController
@Tag(name = "AWS labs", description = "AWS CLI / Terraform tasks graded on aws-emulator")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AwsLabController {

	private final AwsLabService service;

	private final FeatureFlags flags;

	@Operation(summary = "Labs with the member's progress")
	@GetMapping("/api/aws-labs")
	ResponseEntity<ListResponse> list(Authentication authentication) {
		long userId = allowed(authentication);
		return noStore(new ListResponse(service.list(userId).stream().map(ListItem::of).toList()));
	}

	@Operation(summary = "One lab: task, starter, hints, checks (never the probes) and the member's latest run")
	@GetMapping("/api/aws-labs/{slug}")
	ResponseEntity<DetailResponse> get(Authentication authentication, @PathVariable String slug) {
		long userId = allowed(authentication);
		return noStore(DetailResponse.of(service.detail(userId, slug)));
	}

	@Operation(summary = "Queue a run of the member's script in a fresh AWS sandbox")
	@PostMapping("/api/aws-labs/{slug}/runs")
	ResponseEntity<RunBody> run(Authentication authentication, @PathVariable String slug, @RequestBody ScriptBody body) {
		long userId = allowed(authentication);
		return noStore(RunBody.of(service.run(userId, slug, body == null ? null : body.script())));
	}

	@Operation(summary = "State of a run: queue position and ETA, running, or graded per check")
	@GetMapping("/api/aws-labs/runs/{id}")
	ResponseEntity<RunBody> state(Authentication authentication, @PathVariable UUID id) {
		long userId = allowed(authentication);
		return noStore(RunBody.of(service.state(userId, id)));
	}

	@Operation(summary = "The model solution (only once the member passed the lab)")
	@GetMapping("/api/aws-labs/{slug}/solution")
	ResponseEntity<SolutionBody> solution(Authentication authentication, @PathVariable String slug) {
		long userId = allowed(authentication);
		return noStore(new SolutionBody(service.solution(userId, slug)));
	}

	private long allowed(Authentication authentication) {
		if (!flags.isEnabled(Flag.AWS_LABS, authentication) || !(authentication.getPrincipal() instanceof SessionUser user)) {
			throw new NotFoundException("Not found");
		}
		return user.id();
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	record ListResponse(List<ListItem> items) {
	}

	record ListItem(String slug, int order, String mode, String access, String level, int minutes, Text title,
			Text summary, boolean locked, int runs, boolean passed, Instant lastAt) {

		static ListItem of(AwsLabService.Listed l) {
			AwsLab lab = l.lab();
			LabRun.Progress p = l.progress();
			return new ListItem(lab.slug(), lab.order(), lab.mode().name(), lab.access().name(), lab.level(),
					lab.minutes(), lab.title(), lab.summary(), l.locked(), p == null ? 0 : p.runs(), p != null && p.passed(),
					p == null ? null : p.lastAt());
		}

	}

	record CheckBody(String id, Text title, Text explain) {
	}

	/**
	 * Never the probes; the takeaway and the solution flag only matter once passed. A locked lab is its name, summary
	 * and numbers: no task, hints, starter, checks or earlier run.
	 */
	record DetailResponse(String slug, int order, String mode, String access, String level, int minutes, Text title,
			Text summary, Text task, List<Text> hints, Text takeaway, String starter, List<CheckBody> checks,
			boolean locked, boolean passed, String lastScript, RunBody lastRun) {

		static DetailResponse of(AwsLabService.Detail d) {
			AwsLab lab = d.lab();
			if (d.locked()) {
				return new DetailResponse(lab.slug(), lab.order(), lab.mode().name(), lab.access().name(), lab.level(),
						lab.minutes(), lab.title(), lab.summary(), null, List.of(), null, "", List.of(), true, d.passed(),
						null, null);
			}
			LabRun last = d.lastRun();
			RunBody lastRun = last == null || last.result() == null ? null
					: new RunBody(last.id(), lab.slug(), "DONE", 0, 0, ResultBody.of(last.result()), null, d.passed());
			return new DetailResponse(lab.slug(), lab.order(), lab.mode().name(), lab.access().name(), lab.level(),
					lab.minutes(), lab.title(), lab.summary(), lab.task(), lab.hints(), d.passed() ? lab.takeaway() : null,
					lab.starter(), lab.checks().stream().map(c -> new CheckBody(c.id(), c.title(), c.explain())).toList(),
					false, d.passed(), d.lastScript(), lastRun);
		}

	}

	record CheckResult(String id, boolean passed, String found) {
	}

	record ResultBody(boolean passed, List<CheckResult> checks, int scriptExit, boolean timedOut,
			boolean outputExceeded, String output, long bootMs, long scriptMs) {

		static ResultBody of(AwsResult r) {
			return new ResultBody(r.passed(),
					r.checks().stream().map(c -> new CheckResult(c.id(), c.passed(), c.found())).toList(), r.scriptExit(),
					r.timedOut(), r.outputExceeded(), r.output(), r.bootMs(), r.scriptMs());
		}

	}

	/** {@code phase}: QUEUED | RUNNING | DONE | FAILED. */
	record RunBody(UUID id, String lab, String phase, long position, long etaSeconds, ResultBody result, String error,
			boolean solutionUnlocked) {

		static RunBody of(AwsLabService.RunState s) {
			return new RunBody(s.id(), s.lab(), s.phase(), s.position(), s.etaSeconds(),
					s.result() == null ? null : ResultBody.of(s.result()), s.error(), s.solutionUnlocked());
		}

	}

	record ScriptBody(String script) {
	}

	record SolutionBody(String solution) {
	}

}
