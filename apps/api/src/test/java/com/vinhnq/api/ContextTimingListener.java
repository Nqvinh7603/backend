package com.vinhnq.api;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.ApplicationContext;
import org.springframework.core.Ordered;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.TestExecutionListener;

/**
 * Records which Spring test context every test class ran in, and how long building that context took (cache miss), to
 * {@code target/test-contexts/fork-<pid>.tsv} (one file per surefire fork). CI turns it into the per-context table of the job summary
 * (.github/scripts/SurefireSummary.java). A context is labelled by the first test class that built it in its fork.
 */
public class ContextTimingListener implements TestExecutionListener, Ordered {

	private static final Map<ApplicationContext, String> LABELS = new ConcurrentHashMap<>();

	private static final Path OUT = Path.of("target", "test-contexts",
			"fork-" + ProcessHandle.current().pid() + ".tsv");

	@Override
	public int getOrder() {
		return Ordered.HIGHEST_PRECEDENCE;
	}

	@Override
	public void beforeTestClass(TestContext testContext) {
		long start = System.nanoTime();
		ApplicationContext context = testContext.getApplicationContext();
		long loadMs = (System.nanoTime() - start) / 1_000_000;
		String name = testContext.getTestClass().getName();
		boolean built = LABELS.putIfAbsent(context, name) == null;
		write(name + "\t" + LABELS.get(context) + "\t" + (built ? loadMs : 0) + "\n");
	}

	private static synchronized void write(String line) {
		try {
			Files.createDirectories(OUT.getParent());
			Files.writeString(OUT, line, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
		}
		catch (IOException e) {
			// Diagnostics only: never fail a test over it.
		}
	}

}
