package com.vinhnq.api.trace.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonRawValue;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.trace.application.TraceService;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.net.URI;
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
import org.springframework.web.bind.annotation.RestController;

/**
 * "Chạy từng dòng" for a member's own code: queue a trace, poll it, read today's quota. Needs a session. Errors:
 * 400 invalid input, 403 {@code pro_required} (free quota used up), 429 {@code rate_limited} and 503
 * {@code runner_unavailable} from the code runner.
 */
@RestController
@Tag(name = "Trace", description = "Step through your own Java program line by line")
@RequestMapping("/api/trace")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class TraceController {

	private final TraceService traces;

	private final CurrentUser currentUser;

	record StartRequest(String source, String stdin) {
	}

	record QuotaBody(int limit, int used, int remaining) {

		static QuotaBody of(TraceService.Quota quota) {
			return new QuotaBody(quota.limit(), quota.used(), Math.max(0, quota.limit() - quota.used()));
		}

	}

	/** {@code trace} is the tracer's JSON object as it came out of the sandbox (see the tracer's Probe class). */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	record RunBody(UUID id, String status, long queuePosition, String error, @JsonRawValue String trace, QuotaBody quota) {
	}

	@Operation(summary = "Today's trace quota (limit 0 = no daily limit: Pro)")
	@GetMapping("/quota")
	ResponseEntity<QuotaBody> quota(@AuthenticationPrincipal SessionUser principal) {
		return noStore(ResponseEntity.ok(), QuotaBody.of(traces.quota(currentUser.of(principal).id())));
	}

	@Operation(summary = "Queue a trace of the given Java source (stdin optional)")
	@PostMapping("/runs")
	ResponseEntity<RunBody> start(@AuthenticationPrincipal SessionUser principal, @RequestBody StartRequest body) {
		long userId = currentUser.of(principal).id();
		UUID id = traces.start(userId, body == null ? null : body.source(), body == null ? null : body.stdin());
		return noStore(ResponseEntity.accepted().location(URI.create("/api/trace/runs/" + id)), body(userId, traces.get(userId, id)));
	}

	@Operation(summary = "State of a trace; the steps once the sandbox is done")
	@GetMapping("/runs/{id}")
	ResponseEntity<RunBody> run(@AuthenticationPrincipal SessionUser principal, @PathVariable UUID id) {
		long userId = currentUser.of(principal).id();
		return noStore(ResponseEntity.ok(), body(userId, traces.get(userId, id)));
	}

	private RunBody body(long userId, TraceService.Run run) {
		return new RunBody(run.id(), run.status().name(), run.position(), run.error(), run.trace(),
				QuotaBody.of(traces.quota(userId)));
	}

	private static <T> ResponseEntity<T> noStore(ResponseEntity.BodyBuilder builder, T body) {
		return builder.cacheControl(CacheControl.noStore()).body(body);
	}

}
