package com.vinhnq.api.awslab.domain;

import java.util.List;

/**
 * One AWS lab: a task on S3 / IAM / SQS / DynamoDB / Lambda / VPC, solved with AWS CLI commands ({@link Mode#CLI}) or a
 * Terraform file ({@link Mode#TERRAFORM}) that runs against aws-emulator in a throwaway sandbox. Grading is declarative:
 * after the learner's code, the sandbox runs {@code probes} (read-only AWS CLI queries, never shown to the member) and
 * {@link AwsGrader} checks their JSON output against {@code checks}. IAM is stored but not enforced by the emulator, so
 * labs grade what was declared (the policy document), never what is allowed.
 *
 * @param probes shell snippets run as the sandbox's probe user, 1-based in {@link Check#probe()}
 * @param solution the model answer, only shown to a member who passed
 */
public record AwsLab(String slug, int order, Mode mode, Access access, String level, int minutes, Text title,
		Text summary, Text task, List<Text> hints, Text takeaway, String starter, String solution, List<String> probes,
		List<Check> checks) {

	public AwsLab {
		hints = List.copyOf(hints);
		probes = List.copyOf(probes);
		checks = List.copyOf(checks);
	}

	public enum Mode {

		/** A bash script of AWS CLI commands; the code_job kind is AWS_CLI. */
		CLI,
		/** One main.tf (the provider is preconfigured); the sandbox runs init, plan and apply; kind AWS_TF. */
		TERRAFORM;

		public String jobKind() {
			return this == CLI ? "AWS_CLI" : "AWS_TF";
		}

	}

	public enum Access {

		/** Open to every signed-in member (the free sample). */
		FREE,
		/** Pro (or Max, or staff with the Pro bypass). */
		PRO

	}

	/**
	 * A declarative assertion on one probe's JSON output.
	 *
	 * @param probe 1-based index into {@link AwsLab#probes()}
	 * @param path dotted path into the JSON ({@code Rules.*.Transitions.*.Days}); {@code *} spreads an array or an
	 *     object's values, {@code @json} parses a string that holds JSON (SQS RedrivePolicy); empty = the whole document
	 * @param op what must hold for the values found at {@code path}
	 * @param value the expected value (a regex for {@link Op#MATCHES} / {@link Op#ALL_MATCH} / {@link Op#NONE_MATCH},
	 *     a number for {@link Op#COUNT_AT_LEAST}); unused by {@link Op#EXISTS}
	 */
	public record Check(String id, int probe, String path, Op op, String value, Text title, Text explain) {
	}

	public enum Op {

		/** At least one value, and every value equals {@code value} (numbers and booleans compare as text). */
		EQUALS,
		/** Some value equals {@code value}. */
		CONTAINS,
		/** Some value matches the regex {@code value}. */
		MATCHES,
		/** At least one value, and every value matches the regex. */
		ALL_MATCH,
		/** No value matches the regex (an empty result passes only if the probe itself succeeded). */
		NONE_MATCH,
		/** At least one non-null value. */
		EXISTS,
		/** At least {@code value} values. */
		COUNT_AT_LEAST

	}

}
