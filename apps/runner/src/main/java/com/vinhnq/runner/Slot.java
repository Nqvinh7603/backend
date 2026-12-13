package com.vinhnq.runner;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.util.Properties;

/**
 * One sandbox container, reached only through a small shared tmpfs directory (the sandbox has no network).
 * Protocol (all writes are write-to-temp + atomic rename):
 * <pre>
 *   sandbox boots      → ready            (bootId=…)
 *   runner dispatches  → job/             (job.properties, Main.java, t1.in … tN.in)
 *   sandbox finishes   → result/          (result.properties, compile.txt, tN.out, tN.err) and exits;
 *                                          Docker restarts it → a new ready with a new bootId
 * </pre>
 * A boot id is used for one job only, so every job starts in a freshly created container.
 */
public final class Slot {

	/** Per-file read cap: stdout cap is at most 256 KB in the worker; anything bigger is not ours. */
	static final int MAX_FILE = 300 * 1024;

	static final Duration SLACK = Duration.ofSeconds(15);

	private final Path dir;

	private String lastBoot;

	public Slot(Path dir) {
		this.dir = dir;
	}

	public Path dir() {
		return dir;
	}

	/** Boot id of a sandbox that has not run anything yet, or null if none is ready right now. */
	public String freshBoot() {
		String boot = readBoot();
		return boot != null && !boot.equals(lastBoot) ? boot : null;
	}

	/** A boot id serves one job: the next job waits for a restarted container (used by {@link AwsSlot} too). */
	void burn(String boot) {
		lastBoot = boot;
	}

	/** The boot id the sandbox advertises now (null when none). */
	String currentBoot() {
		return readBoot();
	}

	private String readBoot() {
		try {
			Path ready = dir.resolve("ready");
			if (!Files.isRegularFile(ready, LinkOption.NOFOLLOW_LINKS)) {
				return null;
			}
			Properties props = new Properties();
			try (InputStream in = Files.newInputStream(ready)) {
				props.load(in);
			}
			return props.getProperty("bootId");
		}
		catch (IOException | IllegalArgumentException e) {
			return null;
		}
	}

	/**
	 * Hands the job to the sandbox with boot id {@code boot} and waits for its result. The boot id is burnt
	 * whatever happens, so the next job waits for a restarted container.
	 */
	public RawResult run(Job job, String boot, Duration compileTimeout) throws SandboxException {
		lastBoot = boot;
		Duration budget = compileTimeout.plusMillis((long) job.inputs().size() * (job.timeMs() + 3000)).plus(SLACK);
		long deadline = System.nanoTime() + budget.toNanos();
		Path jobDir = dir.resolve("job");
		Path resultDir = dir.resolve("result");
		try {
			deleteTree(resultDir);
			deleteTree(jobDir);
			Path tmp = dir.resolve("job.tmp");
			deleteTree(tmp);
			Files.createDirectory(tmp);
			setMode(tmp, "rwxrwx---");
			write(tmp.resolve("Main.java"), job.source().getBytes(StandardCharsets.UTF_8));
			for (int i = 0; i < job.inputs().size(); i++) {
				write(tmp.resolve("t" + (i + 1) + ".in"), job.inputs().get(i).getBytes(StandardCharsets.UTF_8));
			}
			Properties props = new Properties();
			props.setProperty("id", job.id().toString());
			props.setProperty("tests", String.valueOf(job.inputs().size()));
			props.setProperty("timeMs", String.valueOf(job.timeMs()));
			props.setProperty("memoryMb", String.valueOf(job.memoryMb()));
			props.setProperty("outputBytes", String.valueOf(job.outputBytes()));
			props.setProperty("compileTimeMs", String.valueOf(compileTimeout.toMillis()));
			ByteArrayOutputStream bytes = new ByteArrayOutputStream();
			props.store(bytes, null);
			write(tmp.resolve("job.properties"), bytes.toByteArray());
			move(tmp, jobDir);
		}
		catch (IOException | UncheckedIOException e) {
			throw new SandboxException("could not hand the job to the sandbox: " + e.getMessage());
		}
		try {
			Path done = resultDir.resolve("result.properties");
			while (!Files.isRegularFile(done, LinkOption.NOFOLLOW_LINKS)) {
				if (System.nanoTime() > deadline) {
					throw new SandboxException("sandbox did not answer within " + budget.toSeconds() + " s");
				}
				String now = readBoot();
				if (now != null && !now.equals(boot)) {
					throw new SandboxException("sandbox restarted during the job (killed: memory or crash)");
				}
				Thread.sleep(25);
			}
			return read(job, boot, resultDir);
		}
		catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new SandboxException("runner stopping");
		}
		finally {
			try {
				deleteTree(jobDir);
				deleteTree(resultDir);
			}
			catch (IOException ignored) {
			}
		}
	}

	private RawResult read(Job job, String boot, Path resultDir) throws SandboxException {
		try {
			Properties props = new Properties();
			props.load(new java.io.StringReader(text(resultDir.resolve("result.properties"), 64 * 1024)));
			if (!job.id().toString().equals(props.getProperty("id")) || !boot.equals(props.getProperty("bootId"))) {
				throw new SandboxException("result does not belong to this job");
			}
			int ran = Integer.parseInt(props.getProperty("tests", "0"));
			if (ran < 0 || ran > job.inputs().size()) {
				throw new SandboxException("bad test count in result");
			}
			RawResult.Compile compile = new RawResult.Compile(Boolean.parseBoolean(props.getProperty("compile.ok")),
					Long.parseLong(props.getProperty("compile.timeMs", "0")),
					Boolean.parseBoolean(props.getProperty("compile.timedOut")),
					text(resultDir.resolve("compile.txt"), MAX_FILE));
			java.util.List<RawResult.Test> tests = new java.util.ArrayList<>();
			for (int i = 1; i <= ran; i++) {
				String p = "t" + i + ".";
				tests.add(new RawResult.Test(Integer.parseInt(props.getProperty(p + "exit", "-1")),
						Long.parseLong(props.getProperty(p + "timeMs", "0")),
						Long.parseLong(props.getProperty(p + "memoryKb", "0")),
						Boolean.parseBoolean(props.getProperty(p + "timedOut")),
						Boolean.parseBoolean(props.getProperty(p + "outputExceeded")),
						text(resultDir.resolve("t" + i + ".out"), MAX_FILE), text(resultDir.resolve("t" + i + ".err"), MAX_FILE)));
			}
			return new RawResult(boot, compile, tests);
		}
		catch (IOException | NumberFormatException e) {
			throw new SandboxException("unreadable result: " + e.getMessage());
		}
	}

	/** Bounded read; invalid UTF-8 becomes U+FFFD and NUL is dropped (Postgres text/jsonb refuse it). */
	static String text(Path file, int max) throws IOException {
		if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) {
			return "";
		}
		byte[] bytes;
		try (InputStream in = Files.newInputStream(file)) {
			bytes = in.readNBytes(max);
		}
		var decoder = StandardCharsets.UTF_8.newDecoder()
			.onMalformedInput(CodingErrorAction.REPLACE)
			.onUnmappableCharacter(CodingErrorAction.REPLACE);
		return decoder.decode(ByteBuffer.wrap(bytes)).toString().replace("\u0000", "");
	}

	static void write(Path file, byte[] bytes) throws IOException {
		Files.write(file, bytes);
		setMode(file, "rw-rw----");
	}

	static void setMode(Path path, String mode) throws IOException {
		Files.setPosixFilePermissions(path, PosixFilePermissions.fromString(mode));
	}

	static void move(Path from, Path to) throws IOException {
		try {
			Files.move(from, to, StandardCopyOption.ATOMIC_MOVE);
		}
		catch (AtomicMoveNotSupportedException e) {
			Files.move(from, to);
		}
	}

	static void deleteTree(Path path) throws IOException {
		if (Files.isDirectory(path, LinkOption.NOFOLLOW_LINKS)) {
			try (DirectoryStream<Path> entries = Files.newDirectoryStream(path)) {
				for (Path entry : entries) {
					deleteTree(entry);
				}
			}
		}
		try {
			Files.delete(path);
		}
		catch (NoSuchFileException ignored) {
		}
	}

	public static final class SandboxException extends Exception {

		public SandboxException(String message) {
			super(message);
		}

	}

}
