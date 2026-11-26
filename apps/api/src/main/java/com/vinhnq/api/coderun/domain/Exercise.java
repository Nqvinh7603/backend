package com.vinhnq.api.coderun.domain;

import java.util.List;
import java.util.Map;

/**
 * A runnable exercise (resources/exercises/&lt;slug&gt;/). The slug is the lab's post slug, so the editor shows up
 * on /project/&lt;slug&gt;/.
 */
public record Exercise(String slug, Map<String, String> titles, Map<String, String> statements, String starter,
		List<TestCase> examples, List<TestCase> hidden, int timeLimitMs, int memoryMb) {

	public Exercise {
		titles = Map.copyOf(titles);
		statements = Map.copyOf(statements);
		examples = List.copyOf(examples);
		hidden = List.copyOf(hidden);
	}

	public String title(String locale) {
		return titles.getOrDefault(locale, titles.get("vi"));
	}

	public String statement(String locale) {
		return statements.getOrDefault(locale, statements.get("vi"));
	}

	/** RUN = the visible examples; SUBMIT = examples then hidden tests. */
	public List<TestCase> testsFor(RunMode mode) {
		if (mode == RunMode.RUN) {
			return examples;
		}
		return java.util.stream.Stream.concat(examples.stream(), hidden.stream()).toList();
	}

}
