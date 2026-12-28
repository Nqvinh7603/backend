import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * One-shot sandbox worker (PID 1 of a throwaway container). Lifecycle:
 * <ol>
 * <li>clean the I/O directory, publish {@code ready} with a fresh boot id;</li>
 * <li>wait for the runner to drop a {@code job/} directory (Main.java, t1.in..tN.in, job.properties);</li>
 * <li>compile and run every test as the unprivileged job uid (no capabilities, rlimits, no-new-privs);</li>
 * <li>test inputs sit in a root-only directory; each test only gets its own on stdin;</li>
 * <li>write {@code result/} (raw facts only: stdout, stderr, exit code, time, memory) and exit, so Docker
 * restarts the container with fresh tmpfs, pid and IPC namespaces before the next job.</li>
 * </ol>
 * The worker never sees expected outputs: the API grades. Nothing here trusts the submission; the job uid
 * cannot read the I/O directory (mode 2770, group sbxio) nor signal or trace PID 1.
 */
public final class Worker {

	static final long BOOT = System.nanoTime();

	static final String BOOT_ID = UUID.randomUUID().toString();

	static final int STDERR_CAP = 8 * 1024;

	static final int COMPILE_OUTPUT_CAP = 32 * 1024;

	static final long MAX_SOURCE = 64 * 1024;

	static final long MAX_INPUT = 1024 * 1024;

	static final int MAX_TESTS = 20;

	final Path io = Path.of(env("IO_DIR", "/io"));

	final Path work = Path.of(env("WORK_DIR", "/work"));

	final Path scratch = Path.of(env("SCRATCH_DIR", "/scratch"));

	final int jobUid = Integer.parseInt(env("JOB_UID", "61001"));

	final long minLifetimeMs = Long.parseLong(env("MIN_LIFETIME_MS", "10000"));

	final int jobNproc = Integer.parseInt(env("JOB_NPROC", "64"));

	final String javaBin = env("JAVA_HOME", "/opt/jre") + "/bin/java";

	public static void main(String[] args) throws Exception {
		new Worker().run();
	}

	static String env(String key, String fallback) {
		String value = System.getenv(key);
		return value == null || value.isBlank() ? fallback : value;
	}

	void run() throws Exception {
		if (jobUid < 1000) {
			throw new IllegalStateException("JOB_UID must be an unprivileged uid");
		}
		clean(io, false);
		Path ready = io.resolve("ready");
		writeAtomically(ready, ("bootId=" + BOOT_ID + "\n").getBytes(StandardCharsets.UTF_8));
		log("ready " + BOOT_ID);
		Path jobDir = io.resolve("job");
		while (!Files.isRegularFile(jobDir.resolve("job.properties"))) {
			Thread.sleep(50);
		}
		Files.deleteIfExists(ready);
		Properties job = load(jobDir.resolve("job.properties"), 4096);
		String id = job.getProperty("id", "");
		int tests = Math.min(MAX_TESTS, Integer.parseInt(job.getProperty("tests", "0")));
		long timeMs = clamp(Long.parseLong(job.getProperty("timeMs", "2000")), 100, 10_000);
		int memoryMb = (int) clamp(Long.parseLong(job.getProperty("memoryMb", "128")), 32, 256);
		int outputBytes = (int) clamp(Long.parseLong(job.getProperty("outputBytes", "65536")), 1024, 256 * 1024);
		long compileMs = clamp(Long.parseLong(job.getProperty("compileTimeMs", "20000")), 1000, 60_000);
		// Watchdog: whatever happens below, PID 1 halts by this deadline and the container is recreated.
		long deadline = compileMs + tests * (timeMs + 3000) + 10_000;
		Thread watchdog = new Thread(() -> {
			try {
				Thread.sleep(deadline);
				log("watchdog: job " + id + " over " + deadline + " ms, halting");
				Runtime.getRuntime().halt(3);
			}
			catch (InterruptedException ignored) {
			}
		}, "watchdog");
		watchdog.setDaemon(true);
		watchdog.start();
		log("job " + id + " tests=" + tests);

		Properties result = new Properties();
		result.setProperty("id", id);
		result.setProperty("bootId", BOOT_ID);
		Path src = work.resolve("src");
		Files.createDirectories(src);
		copyBounded(jobDir.resolve("Main.java"), src.resolve("Main.java"), MAX_SOURCE);
		// Inputs (hidden tests included) in a root-only directory: the job uid cannot list or read them. Each test gets its
		// own as stdin, opened by PID 1 before the switch to the job uid, so no test can peek at another one.
		Path inputs = Files.createDirectories(work.resolve("in"));
		setMode(inputs, "rwx------");
		for (int i = 1; i <= tests; i++) {
			Path input = inputs.resolve("t" + i + ".in");
			copyBounded(jobDir.resolve("t" + i + ".in"), input, MAX_INPUT);
			setMode(input, "rw-------");
		}
		Path out = Files.createDirectories(io.resolve("result.tmp"));
		setMode(out, "rwxrwx---");

		Exec compile = exec(List.of(javaBin, "-Xshare:auto", "-Xmx160m", "-Xss4m",
				"-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:CICompilerCount=1", "-XX:-UsePerfData",
				"-m", "jdk.compiler/com.sun.tools.javac.Main", "-proc:none", "-implicit:none", "-encoding", "UTF-8",
				"-Xmaxerrs", "30", "-Xdiags:compact", "-g:none", "-d", scratch.toString(), src.resolve("Main.java").toString()),
				null, compileMs, COMPILE_OUTPUT_CAP, COMPILE_OUTPUT_CAP, true);
		killJobProcesses();
		// /scratch belongs to the job uid (0700): PID 1 cannot even stat it, so trust javac's exit code.
		boolean compiled = compile.exit == 0 && !compile.timedOut;
		result.setProperty("compile.ok", String.valueOf(compiled));
		result.setProperty("compile.timeMs", String.valueOf(compile.timeMs));
		result.setProperty("compile.timedOut", String.valueOf(compile.timedOut));
		write(out.resolve("compile.txt"), compile.stdout);
		int ran = 0;
		if (compiled) {
			for (int i = 1; i <= tests; i++) {
				List<String> cmd = List.of(javaBin, "-Xmx" + memoryMb + "m", "-Xms8m", "-Xss4m", "-XX:MaxMetaspaceSize=48m",
						"-XX:MaxDirectMemorySize=8m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-XX:CICompilerCount=1",
						"-XX:-UsePerfData", "-Xshare:auto", "-Xlog:disable",
						"--illegal-native-access=deny", "--sun-misc-unsafe-memory-access=deny", "-Djava.io.tmpdir=/tmp",
						"-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8", "-Dstdin.encoding=UTF-8", "-cp", scratch.toString(), "Main");
				Exec test = exec(cmd, inputs.resolve("t" + i + ".in"), timeMs, outputBytes, STDERR_CAP, false);
				killJobProcesses();
				String p = "t" + i + ".";
				result.setProperty(p + "exit", String.valueOf(test.exit));
				result.setProperty(p + "timeMs", String.valueOf(test.timeMs));
				result.setProperty(p + "memoryKb", String.valueOf(test.memoryKb));
				result.setProperty(p + "timedOut", String.valueOf(test.timedOut));
				result.setProperty(p + "outputExceeded", String.valueOf(test.outputExceeded));
				write(out.resolve("t" + i + ".out"), test.stdout);
				write(out.resolve("t" + i + ".err"), test.stderr);
				ran++;
			}
		}
		result.setProperty("tests", String.valueOf(ran));
		ByteArrayOutputStream props = new ByteArrayOutputStream();
		result.store(props, null);
		write(out.resolve("result.properties"), props.toByteArray());
		move(out, io.resolve("result"));
		log("done " + id);
		clean(work, true);
		clean(scratch, true);
		// Docker doubles the restart delay of containers that lived < 10 s; staying up that long keeps it at 100 ms.
		long lived = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - BOOT);
		if (lived < minLifetimeMs) {
			Thread.sleep(minLifetimeMs - lived);
		}
		System.exit(0);
	}

	record Exec(int exit, long timeMs, long memoryKb, boolean timedOut, boolean outputExceeded, byte[] stdout,
			byte[] stderr) {
	}

	/**
	 * Runs {@code command} as the job uid: OOM score raised (killed first), rlimits (processes, file size, CPU,
	 * open files, no core), all groups cleared, no capabilities, no-new-privs. Output is read with hard caps.
	 */
	Exec exec(List<String> command, Path stdin, long timeMs, int stdoutCap, int stderrCap,
			boolean mergeStderr) throws IOException, InterruptedException {
		long cpuSeconds = Math.max(1, (timeMs + 999) / 1000 + 1);
		List<String> full = new ArrayList<>(List.of("/bin/sh", "-c", "echo 1000 > /proc/self/oom_score_adj && exec \"$@\"", "sh",
				"/usr/bin/prlimit", "--nproc=" + jobNproc, "--fsize=" + (8L << 20), "--cpu=" + cpuSeconds,
				"--nofile=64", "--core=0", "--",
				"/bin/setpriv", "--reuid=" + jobUid, "--regid=" + jobUid, "--clear-groups", "--no-new-privs",
				"--inh-caps=-all", "--"));
		command.stream().filter(arg -> !arg.isEmpty()).forEach(full::add);
		ProcessBuilder builder = new ProcessBuilder(full).directory(work.toFile());
		builder.environment().clear();
		builder.environment().put("PATH", "/usr/bin:/bin");
		builder.environment().put("HOME", scratch.toString());
		builder.environment().put("LANG", "C.UTF-8");
		builder.redirectErrorStream(mergeStderr);
		if (stdin != null) {
			builder.redirectInput(stdin.toFile());
		}
		long start = System.nanoTime();
		Process process = builder.start();
		if (stdin == null) {
			process.getOutputStream().close();
		}
		AtomicBoolean exceeded = new AtomicBoolean();
		Capture stdout = new Capture(process.getInputStream(), stdoutCap, exceeded, process);
		Capture stderr = mergeStderr ? null : new Capture(process.getErrorStream(), stderrCap, new AtomicBoolean(), null);
		stdout.start();
		if (stderr != null) {
			stderr.start();
		}
		long limitNanos = TimeUnit.MILLISECONDS.toNanos(timeMs);
		long peakKb = 0;
		boolean timedOut = false;
		while (process.isAlive()) {
			peakKb = Math.max(peakKb, vmHwmKb(process.pid()));
			if (System.nanoTime() - start > limitNanos) {
				timedOut = true;
				process.destroyForcibly();
				break;
			}
			process.waitFor(20, TimeUnit.MILLISECONDS);
		}
		process.waitFor(2, TimeUnit.SECONDS);
		long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
		stdout.join(1000);
		if (stderr != null) {
			stderr.join(1000);
		}
		int exit = process.isAlive() ? -1 : process.exitValue();
		return new Exec(exit, elapsed, peakKb, timedOut, exceeded.get(), stdout.bytes(),
				stderr == null ? new byte[0] : stderr.bytes());
	}

	/** Reads a stream into a bounded buffer; past the cap it flags and (for stdout) kills the process. */
	static final class Capture extends Thread {

		final InputStream in;

		final int cap;

		final AtomicBoolean exceeded;

		final Process process;

		final ByteArrayOutputStream buffer = new ByteArrayOutputStream();

		Capture(InputStream in, int cap, AtomicBoolean exceeded, Process process) {
			super("capture");
			setDaemon(true);
			this.in = in;
			this.cap = cap;
			this.exceeded = exceeded;
			this.process = process;
		}

		@Override
		public void run() {
			byte[] chunk = new byte[8192];
			try (in) {
				int n;
				while ((n = in.read(chunk)) != -1) {
					int room = cap - buffer.size();
					if (n > room) {
						buffer.write(chunk, 0, Math.max(0, room));
						exceeded.set(true);
						if (process != null) {
							process.destroyForcibly();
						}
						in.transferTo(OutputStream.nullOutputStream());
						return;
					}
					buffer.write(chunk, 0, n);
				}
			}
			catch (IOException ignored) {
			}
		}

		synchronized byte[] bytes() {
			return buffer.toByteArray();
		}

	}

	static long vmHwmKb(long pid) {
		try {
			for (String line : Files.readAllLines(Path.of("/proc", String.valueOf(pid), "status"))) {
				if (line.startsWith("VmHWM:")) {
					return Long.parseLong(line.replaceAll("[^0-9]", ""));
				}
			}
		}
		catch (IOException | RuntimeException ignored) {
		}
		return 0;
	}

	/** SIGKILL every process owned by the job uid (children the submission spawned), until none is left. */
	void killJobProcesses() {
		String needle = "\t" + jobUid + "\t";
		for (int round = 0; round < 50; round++) {
			int found = 0;
			try (DirectoryStream<Path> procs = Files.newDirectoryStream(Path.of("/proc"), p -> p.getFileName().toString().matches("\\d+"))) {
				for (Path proc : procs) {
					try {
						for (String line : Files.readAllLines(proc.resolve("status"))) {
							if (line.startsWith("Uid:") && line.contains(needle)) {
								found++;
								ProcessHandle.of(Long.parseLong(proc.getFileName().toString())).ifPresent(ProcessHandle::destroyForcibly);
								break;
							}
						}
					}
					catch (IOException | RuntimeException ignored) {
					}
				}
			}
			catch (IOException ignored) {
			}
			if (found == 0) {
				return;
			}
			try {
				Thread.sleep(20);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				return;
			}
		}
	}

	static long clamp(long value, long min, long max) {
		return Math.max(min, Math.min(max, value));
	}

	static Properties load(Path file, long max) throws IOException {
		if (Files.size(file) > max) {
			throw new IOException("job.properties too large");
		}
		Properties properties = new Properties();
		try (InputStream in = Files.newInputStream(file)) {
			properties.load(in);
		}
		return properties;
	}

	static void copyBounded(Path from, Path to, long max) throws IOException {
		if (!Files.isRegularFile(from) || Files.isSymbolicLink(from) || Files.size(from) > max) {
			throw new IOException("bad job file " + from.getFileName());
		}
		Files.copy(from, to, StandardCopyOption.REPLACE_EXISTING);
		setMode(to, "rw-r--r--");
	}

	static void write(Path file, byte[] bytes) throws IOException {
		Files.write(file, bytes);
		setMode(file, "rw-rw----");
	}

	static void writeAtomically(Path target, byte[] bytes) throws IOException {
		Path tmp = target.resolveSibling("." + target.getFileName() + ".tmp");
		write(tmp, bytes);
		move(tmp, target);
	}

	static void move(Path from, Path to) throws IOException {
		try {
			Files.move(from, to, StandardCopyOption.ATOMIC_MOVE);
		}
		catch (AtomicMoveNotSupportedException e) {
			Files.move(from, to);
		}
	}

	static void setMode(Path path, String mode) throws IOException {
		Files.setPosixFilePermissions(path, PosixFilePermissions.fromString(mode));
	}

	/** Deletes the contents of a directory (not the directory itself). */
	static void clean(Path dir, boolean quiet) {
		try (DirectoryStream<Path> entries = Files.newDirectoryStream(dir)) {
			for (Path entry : entries) {
				deleteTree(entry);
			}
		}
		catch (IOException | UncheckedIOException e) {
			if (!quiet) {
				log("clean " + dir + ": " + e);
			}
		}
	}

	static void deleteTree(Path path) throws IOException {
		if (Files.isDirectory(path) && !Files.isSymbolicLink(path)) {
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

	static void log(String message) {
		System.out.println("sandbox-worker " + message);
	}

}
