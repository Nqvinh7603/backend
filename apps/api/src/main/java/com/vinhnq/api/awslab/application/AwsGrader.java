package com.vinhnq.api.awslab.application;

import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.awslab.domain.AwsResult;
import com.vinhnq.api.coderun.domain.RawRun;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Grades an AWS lab run from the raw facts the runner stored: {@code tests[0]} is the learner's script,
 * {@code tests[i]} is probe {@code i} (stdout = the AWS CLI's JSON). Each {@link AwsLab.Check} reads one probe's JSON at
 * a dotted path and applies its operator. A probe that failed (non-zero exit, not JSON) fails every check that reads
 * it: the resource the check looks for does not exist. Pure function, no I/O.
 */
public final class AwsGrader {

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final int FOUND_MAX = 160;

	private AwsGrader() {
	}

	public static AwsResult grade(List<AwsLab.Check> checks, RawRun raw) {
		List<RawRun.Test> tests = raw == null ? List.of() : raw.tests();
		RawRun.Test script = tests.isEmpty() ? null : tests.get(0);
		List<AwsResult.CheckOutcome> outcomes = new ArrayList<>();
		for (AwsLab.Check check : checks) {
			RawRun.Test probe = check.probe() < tests.size() ? tests.get(check.probe()) : null;
			outcomes.add(evaluate(check, probe));
		}
		boolean passed = !outcomes.isEmpty() && outcomes.stream().allMatch(AwsResult.CheckOutcome::passed);
		return new AwsResult(passed, outcomes, script == null ? -1 : script.exit(), script != null && script.timedOut(),
				script != null && script.outputExceeded(), script == null ? "" : script.stdout(),
				raw == null || raw.compile() == null ? 0 : raw.compile().timeMs(), script == null ? 0 : script.timeMs());
	}

	static AwsResult.CheckOutcome evaluate(AwsLab.Check check, RawRun.Test probe) {
		if (probe == null || probe.exit() != 0) {
			return new AwsResult.CheckOutcome(check.id(), false, null);
		}
		JsonNode root = parse(probe.stdout());
		if (root == null) {
			return new AwsResult.CheckOutcome(check.id(), false, null);
		}
		List<JsonNode> values = resolve(root, check.path());
		List<String> texts = values.stream().filter(v -> v != null && !v.isNull()).map(AwsGrader::text).toList();
		boolean ok = switch (check.op()) {
			case EQUALS -> !texts.isEmpty() && texts.stream().allMatch(check.value()::equals);
			case CONTAINS -> texts.contains(check.value());
			case MATCHES -> texts.stream().anyMatch(t -> Pattern.compile(check.value()).matcher(t).find());
			case ALL_MATCH -> !texts.isEmpty() && texts.stream().allMatch(t -> Pattern.compile(check.value()).matcher(t).find());
			case NONE_MATCH -> texts.stream().noneMatch(t -> Pattern.compile(check.value()).matcher(t).find());
			case EXISTS -> !texts.isEmpty();
			case COUNT_AT_LEAST -> texts.size() >= Integer.parseInt(check.value());
		};
		return new AwsResult.CheckOutcome(check.id(), ok, texts.isEmpty() ? null : found(texts));
	}

	/** Lenient: the AWS CLI prints JSON, a probe built with {@code --output text} prints a bare word (made a string). */
	static JsonNode parse(String stdout) {
		if (stdout == null || stdout.isBlank()) {
			return null;
		}
		String trimmed = stdout.strip();
		try {
			return JSON.readTree(trimmed);
		}
		catch (JacksonException e) {
			return trimmed.contains("\n") ? null : JSON.getNodeFactory().stringNode(trimmed);
		}
	}

	/** Dotted path; {@code *} spreads arrays and object values, {@code @json} parses a JSON string; arrays flatten. */
	static List<JsonNode> resolve(JsonNode root, String path) {
		List<JsonNode> current = new ArrayList<>(List.of(root));
		if (path != null && !path.isBlank()) {
			for (String segment : path.split("\\.")) {
				List<JsonNode> next = new ArrayList<>();
				for (JsonNode node : current) {
					step(node, segment, next);
				}
				current = next;
			}
		}
		// The end of a path that lands on an array means "its elements" (IAM Action is a string or a list).
		List<JsonNode> flat = new ArrayList<>();
		for (JsonNode node : current) {
			if (node.isArray()) {
				node.forEach(flat::add);
			}
			else {
				flat.add(node);
			}
		}
		return flat;
	}

	private static void step(JsonNode node, String segment, List<JsonNode> out) {
		if (node == null || node.isNull() || node.isMissingNode()) {
			return;
		}
		if (segment.equals("*")) {
			if (node.isArray() || node.isObject()) {
				node.forEach(out::add);
			}
			return;
		}
		if (segment.equals("@json")) {
			if (node.isString()) {
				JsonNode parsed = parse(node.asString());
				if (parsed != null) {
					out.add(parsed);
				}
			}
			return;
		}
		if (node.isArray()) {
			// Implicit spread: Statement.Action works whether Statement is one object or a list.
			node.forEach(element -> step(element, segment, out));
			return;
		}
		JsonNode child = node.get(segment);
		if (child != null && !child.isMissingNode()) {
			out.add(child);
		}
	}

	private static String text(JsonNode node) {
		return node.isValueNode() ? node.asString() : node.toString();
	}

	private static String found(List<String> texts) {
		String joined = String.join(", ", texts);
		return joined.length() <= FOUND_MAX ? joined : joined.substring(0, FOUND_MAX - 1) + "…";
	}

}
