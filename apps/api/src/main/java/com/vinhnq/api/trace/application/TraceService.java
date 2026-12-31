package com.vinhnq.api.trace.application;

import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.RawRun;
import com.vinhnq.api.coderun.domain.RunStatus;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * "Chạy từng dòng": runs a member's own Java program in the sandbox with the tracer wrapped around it and hands back
 * the recorded steps. A trace is an ordinary code_job (kind {@value #KIND}), so the queue, the runners and the
 * per-member run limits are the code runner's. On top of those, members without Pro get {@value #FREE_PER_DAY} traces
 * per rolling 24 hours.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TraceService {

	public static final String KIND = "trace:code";

	public static final int FREE_PER_DAY = 5;

	public static final int MAX_SOURCE_BYTES = 20_000;

	public static final int MAX_STDIN_BYTES = 8_000;

	static final int TIME_MS = 10_000;

	static final int MEMORY_MB = 192;

	static final int OUTPUT_BYTES = 256 * 1024;

	private final CodeRunService runs;

	private final ProAccess pro;

	private final TraceBundle bundle;

	private final JsonMapper json;

	/** {@code limit} 0 = no daily limit of its own (Pro). */
	public record Quota(int limit, int used) {

		public boolean exhausted() {
			return limit > 0 && used >= limit;
		}

	}

	/** {@code trace}: the tracer's JSON, verbatim, once the job is done and its output is a readable trace. */
	public record Run(UUID id, RunStatus status, long position, String error, String trace) {
	}

	@Transactional(readOnly = true)
	public Quota quota(long userId) {
		if (pro.isPro(userId)) {
			return new Quota(0, 0);
		}
		return new Quota(FREE_PER_DAY, (int) Math.min(Integer.MAX_VALUE, runs.queuedToday(userId, KIND)));
	}

	@Transactional
	public UUID start(long userId, String source, String stdin) {
		String code = source == null ? "" : source.replace("\r\n", "\n");
		String input = stdin == null ? "" : stdin.replace("\r\n", "\n");
		if (code.isBlank()) {
			throw new InvalidInputException("source is empty");
		}
		// Postgres text cannot hold NUL, and the tracer reads the source by its byte length.
		if (code.indexOf('\0') >= 0 || input.indexOf('\0') >= 0) {
			throw new InvalidInputException("source and stdin must be text");
		}
		int bytes = code.getBytes(StandardCharsets.UTF_8).length;
		if (bytes > MAX_SOURCE_BYTES) {
			throw new InvalidInputException("source is larger than " + MAX_SOURCE_BYTES / 1000 + " KB");
		}
		if (input.getBytes(StandardCharsets.UTF_8).length > MAX_STDIN_BYTES) {
			throw new InvalidInputException("stdin is larger than " + MAX_STDIN_BYTES / 1000 + " KB");
		}
		if (quota(userId).exhausted()) {
			throw ProException.proRequired();
		}
		return runs.enqueue(userId, KIND, bundle.source(), List.of(bytes + "\n" + code + input), TIME_MS, MEMORY_MB,
				OUTPUT_BYTES);
	}

	@Transactional(readOnly = true)
	public Run get(long userId, UUID id) {
		CodeRunService.ExternalRun run = runs.externalRun(userId, id).orElseThrow(() -> new NotFoundException("No run " + id));
		if (run.status() != RunStatus.DONE) {
			return new Run(id, run.status(), run.position(), run.status() == RunStatus.FAILED ? "sandbox" : null, null);
		}
		RawRun raw = run.raw();
		if (raw == null || raw.compile() == null || !raw.compile().ok() || raw.tests().isEmpty()) {
			return new Run(id, RunStatus.FAILED, 0, "sandbox", null);
		}
		RawRun.Test test = raw.tests().get(0);
		String trace = readable(test.stdout());
		if (trace != null) {
			return new Run(id, RunStatus.DONE, 0, null, trace);
		}
		// The tracer normally stops itself first; this is the sandbox killing it (time, memory) before it could print, or
		// the tracer itself failing. Its stderr says which (the learner's own output never goes there).
		String reason = test.timedOut() ? "time" : test.outputExceeded() ? "output" : "unreadable";
		log.warn("Trace {} has no readable output ({}, exit {}): {}", id, reason, test.exit(), brief(test.stderr()));
		return new Run(id, RunStatus.FAILED, 0, reason, null);
	}

	private static String brief(String text) {
		String clean = text == null ? "" : text.strip().replaceAll("\\s+", " ");
		return clean.length() <= 400 ? clean : clean.substring(0, 400) + "…";
	}

	private String readable(String stdout) {
		if (stdout == null || stdout.isBlank()) {
			return null;
		}
		try {
			JsonNode node = json.readTree(stdout);
			boolean ok = node.isObject() && node.path("trace").asInt(0) == 1 && node.path("steps").isArray()
					&& node.path("status").isString();
			return ok ? stdout : null;
		}
		catch (RuntimeException ex) {
			return null;
		}
	}

}
