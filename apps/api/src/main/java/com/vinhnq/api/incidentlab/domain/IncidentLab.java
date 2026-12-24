package com.vinhnq.api.incidentlab.domain;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * One simulated production incident: the alert the member is paged with, pre-recorded telemetry, the service's code
 * with a planted bug, the checks that verify a fix in the sandbox, the root-cause question, hints and the postmortem.
 *
 * @param files the service as the member sees it (starter versions), in display order
 * @param solution path → fixed content of the editable files the reference fix changes (shown after the attempt)
 * @param harness hidden {@code public class Main} that runs one check per sandbox test; never sent to the browser
 * @param metricsJson pre-recorded time series (raw JSON, validated by the catalog)
 * @param logsJson pre-recorded log lines (raw JSON, validated by the catalog)
 */
public record IncidentLab(String slug, int order, Level level, int minutes, String service, Text title, Text summary,
		Alert alert, List<LabFile> files, List<Check> checks, int timeLimitMs, int memoryMb, RootCause rootCause,
		List<Text> hints, List<Related> related, Text postmortem, Map<String, String> solution, String harness,
		String metricsJson, String logsJson) {

	/** Progressive hints per lab, revealed one at a time. */
	public static final int HINTS = 3;

	public IncidentLab {
		files = List.copyOf(files);
		checks = List.copyOf(checks);
		hints = List.copyOf(hints);
		related = List.copyOf(related);
		solution = Map.copyOf(solution);
	}

	public enum Level {

		JUNIOR, MID, SENIOR

	}

	public enum Severity {

		SEV1, SEV2, SEV3

	}

	/** What paged the on-call engineer. {@code startedAt} is the incident's own (fictional) time, not the attempt's. */
	public record Alert(Text title, Severity severity, Instant startedAt, Text symptom, Text impact) {
	}

	public record LabFile(String path, boolean editable, String content) {
	}

	/** One sandbox test: the harness runs check {@code id} in its own JVM and prints an authenticated verdict. */
	public record Check(String id, Text title) {
	}

	/** @param wrong why this option is not the root cause; null for the correct one */
	public record Option(String id, Text text, Text wrong) {
	}

	/**
	 * Multiple choice; {@code correct}, {@code explanation} and every option's {@code wrong} only leave the API once the
	 * member answered.
	 */
	public record RootCause(Text question, List<Option> options, String correct, Text explanation) {

		public RootCause {
			options = List.copyOf(options);
		}

		public boolean has(String option) {
			return options.stream().anyMatch(o -> o.id().equals(option));
		}

		/** Option id to the reason it is wrong, for every option but the correct one. */
		public Map<String, Text> wrongReasons() {
			Map<String, Text> reasons = new LinkedHashMap<>();
			options.stream().filter(o -> o.wrong() != null).forEach(o -> reasons.put(o.id(), o.wrong()));
			return reasons;
		}

	}

	/** An interview question on SteelReed ({@code ref} = topic/slug under /interview/). */
	public record Related(String ref, Text title) {
	}

	public Optional<LabFile> file(String path) {
		return files.stream().filter(f -> f.path().equals(path)).findFirst();
	}

}
