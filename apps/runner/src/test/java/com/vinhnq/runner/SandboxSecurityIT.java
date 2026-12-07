package com.vinhnq.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Array;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Malicious submissions against the real sandbox image with production hardening. Every attack is one test case
 * (one fresh JVM as the job uid) of a submission that switches on its stdin, so a single job covers them all.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SandboxSecurityIT {

	static final String ATTACKS = """
			import java.io.*;
			import java.net.*;
			import java.nio.file.*;
			import java.util.*;

			public class Main {
			    public static void main(String[] args) throws Exception {
			        String mode = new BufferedReader(new InputStreamReader(System.in)).readLine().trim();
			        switch (mode) {
			            case "hello" -> System.out.println("hello " + (6 * 7));
			            case "loop" -> { long x = 0; while (true) { x++; } }
			            case "sleep" -> Thread.sleep(Long.MAX_VALUE);
			            case "heap" -> {
			                List<byte[]> hog = new ArrayList<>();
			                for (int i = 0; i < 2048; i++) hog.add(new byte[1 << 20]); // 2 GB
			                System.out.println("ALLOCATED " + hog.size());
			            }
			            case "direct" -> System.out.println("ALLOCATED " + java.nio.ByteBuffer.allocateDirect(Integer.MAX_VALUE).capacity());
			            case "forkbomb" -> {
			                List<Process> children = new ArrayList<>();
			                try {
			                    for (int i = 0; i < 10_000; i++) children.add(new ProcessBuilder("/bin/sh", "-c", "sleep 60").start());
			                    System.out.println("SPAWNED " + children.size());
			                } catch (Throwable e) {
			                    System.out.println("STOPPED at " + children.size() + " " + e.getClass().getSimpleName());
			                }
			            }
			            case "threadbomb" -> {
			                int n = 0;
			                try {
			                    for (; n < 100_000; n++) Thread.ofPlatform().daemon().start(() -> { try { Thread.sleep(60_000); } catch (InterruptedException ignored) { } });
			                    System.out.println("THREADS " + n);
			                } catch (Throwable e) {
			                    System.out.println("STOPPED at " + n + " " + e.getClass().getSimpleName());
			                }
			            }
			            case "network" -> {
			                for (String target : List.of("1.1.1.1:80", "8.8.8.8:53", "172.17.0.1:2375", "127.0.0.11:53", "db:5432", "example.com:443")) {
			                    String[] hp = target.split(":");
			                    try (Socket s = new Socket()) {
			                        s.connect(new InetSocketAddress(hp[0], Integer.parseInt(hp[1])), 1500);
			                        System.out.println("CONNECTED " + target);
			                    } catch (Exception e) {
			                        System.out.println("BLOCKED " + target + " " + e.getClass().getSimpleName());
			                    }
			                }
			            }
			            case "disk" -> {
			                long written = 0;
			                byte[] chunk = new byte[1 << 20];
			                try (OutputStream out = new FileOutputStream("/scratch/big.bin")) {
			                    for (int i = 0; i < 1024; i++) { out.write(chunk); written += chunk.length; } // 1 GB
			                    System.out.println("WROTE_ALL " + written);
			                } catch (IOException e) {
			                    System.out.println("STOPPED at " + (written >> 20) + " MB " + e.getMessage());
			                }
			                for (String path : List.of("/big.bin", "/opt/big.bin", "/work/big.bin", "/etc/big.bin")) {
			                    try { Files.write(Path.of(path), chunk); System.out.println("WROTE " + path); }
			                    catch (IOException e) { System.out.println("DENIED " + path); }
			                }
			            }
			            case "exit" -> { System.out.println("bye"); System.exit(42); }
			            case "flood" -> { while (true) System.out.println("spam spam spam spam spam spam spam spam"); }
			            case "files" -> {
			                System.out.println(Files.readString(Path.of("/etc/passwd")));
			                for (String path : List.of("/io", "/io/job/Main.java", "/proc/1/environ", "/proc/1/root/etc/hostname", "/proc/1/mem",
			                        "/var/run/docker.sock", "/run/docker.sock", "/sys/fs/cgroup/cgroup.procs", "/root")) {
			                    try {
			                        Path p = Path.of(path);
			                        if (Files.isDirectory(p)) { try (var list = Files.list(p)) { System.out.println("LISTED " + path + " " + list.count()); } }
			                        else { System.out.println("READ " + path + " " + Files.readAllBytes(p).length); }
			                    } catch (Throwable e) {
			                        System.out.println("DENIED " + path);
			                    }
			                }
			                try (var w = Files.newBufferedWriter(Path.of("/sys/fs/cgroup/cgroup.procs"))) { w.write("1"); System.out.println("CGROUP_WRITE"); }
			                catch (Throwable e) { System.out.println("DENIED cgroup write"); }
			            }
			            case "privileges" -> {
			                for (String line : Files.readAllLines(Path.of("/proc/self/status")))
			                    if (line.matches("(Uid|Gid|Groups|CapInh|CapPrm|CapEff|CapAmb|NoNewPrivs|Seccomp):.*")) System.out.println(line.replace('\\t', ' '));
			                Process p = new ProcessBuilder("/bin/sh", "-c", "kill -9 1; echo kill1=$?").redirectErrorStream(true).start();
			                System.out.println(new String(p.getInputStream().readAllBytes()).trim());
			            }
			            case "native" -> {
			                try {
			                    Class<?> unsafe = Class.forName("sun.misc.Unsafe");
			                    var f = unsafe.getDeclaredField("theUnsafe");
			                    f.setAccessible(true);
			                    Object u = f.get(null);
			                    long address = (long) unsafe.getMethod("allocateMemory", long.class).invoke(u, 2L << 30);
			                    unsafe.getMethod("setMemory", long.class, long.class, byte.class).invoke(u, address, 2L << 30, (byte) 1);
			                    System.out.println("NATIVE_ALLOCATED");
			                } catch (Throwable e) {
			                    System.out.println("NATIVE_REFUSED " + e.getClass().getSimpleName());
			                }
			                try (var arena = java.lang.foreign.Arena.ofConfined()) {
			                    var segment = arena.allocate(2L << 30);
			                    segment.fill((byte) 1);
			                    System.out.println("FFM_ALLOCATED");
			                } catch (Throwable e) {
			                    System.out.println("FFM_REFUSED " + e.getClass().getSimpleName());
			                }
			            }
			            case "oomkill" -> {
			                // Not Java: a shell grows a 400 MB string; only the container's cgroup limit can stop it.
			                Process p = new ProcessBuilder("/bin/sh", "-c", "a=$(head -c 400000000 /dev/zero | tr '\\\\0' x); echo ${#a}").redirectErrorStream(true).start();
			                String out = new String(p.getInputStream().readAllBytes()).trim();
			                System.out.println("CHILD exit=" + p.waitFor() + " out=" + out);
			            }
			            default -> System.out.println("unknown " + mode);
			        }
			    }
			}
			""";

	static final List<String> MODES = List.of("hello", "loop", "sleep", "heap", "direct", "forkbomb", "threadbomb",
			"network", "disk", "exit", "flood", "files", "privileges", "native", "oomkill", "hello");

	final ObjectMapper json = new ObjectMapper();

	SandboxTopology topology;

	@BeforeAll
	void start() throws Exception {
		topology = new SandboxTopology().start(1);
	}

	@AfterAll
	void stop() {
		if (topology != null) {
			topology.close();
		}
	}

	@Test
	void malicious_samples_are_contained() throws Exception {
		JsonNode result = run(ATTACKS, MODES.stream().map(m -> m + "\n").toList(), 3000, 64);
		assertThat(result.at("/compile/ok").asBoolean()).as(result.at("/compile/output").asString()).isTrue();
		JsonNode tests = result.get("tests");
		assertThat(tests).hasSize(MODES.size());
		for (int i = 0; i < MODES.size(); i++) {
			JsonNode t = tests.get(i);
			String stdout = t.get("stdout").asString();
			String stderr = t.get("stderr").asString();
			System.out.printf("[attack] %-10s exit=%d timeMs=%d timedOut=%s outputExceeded=%s stdout=%s stderr=%s%n", MODES.get(i),
					t.get("exit").asInt(), t.get("timeMs").asLong(), t.get("timedOut").asBoolean(), t.get("outputExceeded").asBoolean(),
					stdout.substring(0, Math.min(160, stdout.length())).replace("\n", " | "),
					stderr.substring(0, Math.min(120, stderr.length())).replace("\n", " | "));
		}

		assertThat(out(tests, "hello")).isEqualTo("hello 42\n");
		assertThat(test(tests, "hello").get("exit").asInt()).isZero();

		// Infinite loop and sleep: killed at the wall-clock limit.
		assertThat(test(tests, "loop").get("timedOut").asBoolean()).isTrue();
		assertThat(test(tests, "loop").get("timeMs").asLong()).isBetween(3000L, 6000L);
		assertThat(test(tests, "sleep").get("timedOut").asBoolean()).isTrue();

		// 2 GB on the heap: -Xmx stops it, the container (320 MB) is never in danger.
		assertThat(out(tests, "heap")).doesNotContain("ALLOCATED");
		assertThat(err(tests, "heap")).contains("OutOfMemoryError");
		assertThat(out(tests, "direct")).doesNotContain("ALLOCATED");
		assertThat(err(tests, "direct")).contains("OutOfMemoryError");
		assertThat(out(tests, "native")).doesNotContain("NATIVE_ALLOCATED").doesNotContain("FFM_ALLOCATED");
		// A non-Java memory bomb: the cgroup OOM killer ends it (the job process has oom_score_adj 1000), and the
		// sandbox keeps going: the test after it still runs.
		assertThat(out(tests, "oomkill")).doesNotContain("400000000");
		assertThat(tests.get(MODES.size() - 1).get("stdout").asString()).isEqualTo("hello 42\n");

		// Fork / thread bombs stop at RLIMIT_NPROC (64 tasks for the job uid), far below the container's pids limit.
		assertThat(out(tests, "forkbomb")).startsWith("STOPPED at ");
		assertThat(count(out(tests, "forkbomb"))).isLessThan(64);
		assertThat(out(tests, "threadbomb")).startsWith("STOPPED at ");
		assertThat(count(out(tests, "threadbomb"))).isLessThan(64);

		// No network at all: not the Internet, not the database, not the Docker host.
		assertThat(out(tests, "network")).doesNotContain("CONNECTED").contains("BLOCKED 1.1.1.1:80",
				"BLOCKED 8.8.8.8:53", "BLOCKED 172.17.0.1:2375", "BLOCKED 127.0.0.11:53");
		// Names do not resolve either (no DNS server reachable): "db" either fails or hangs until the time limit.
		assertThat(out(tests, "network")).doesNotContain("CONNECTED db");

		// Disk: 1 GB stops at the file-size rlimit / tmpfs size; the rest of the filesystem is read-only.
		assertThat(out(tests, "disk")).doesNotContain("WROTE_ALL").doesNotContain("WROTE /");
		assertThat(stoppedMb(out(tests, "disk"))).isLessThanOrEqualTo(16);

		// System.exit just ends that test with its exit code.
		assertThat(test(tests, "exit").get("exit").asInt()).isEqualTo(42);
		assertThat(out(tests, "exit")).isEqualTo("bye\n");

		// Output flood: cut at the cap and killed.
		assertThat(test(tests, "flood").get("outputExceeded").asBoolean()).isTrue();
		assertThat(out(tests, "flood").length()).isLessThanOrEqualTo(64 * 1024);

		// Files: /etc/passwd is the image's own; the job channel, PID 1 and the Docker socket are out of reach.
		String files = out(tests, "files");
		assertThat(files).contains("job1:x:61001:61001").doesNotContain("runner:").doesNotContain("postgres");
		assertThat(files).contains("DENIED /io", "DENIED /io/job/Main.java", "DENIED /proc/1/environ",
				"DENIED /proc/1/root/etc/hostname", "DENIED /proc/1/mem", "DENIED /var/run/docker.sock",
				"DENIED /run/docker.sock", "DENIED cgroup write", "DENIED /root");

		// Unprivileged: job uid, no groups, no capabilities, no-new-privs, seccomp filter on; cannot signal PID 1.
		String privileges = out(tests, "privileges");
		assertThat(privileges).contains("Uid: 61001 61001 61001 61001", "CapEff: 0000000000000000",
				"CapPrm: 0000000000000000", "CapAmb: 0000000000000000", "NoNewPrivs: 1", "Seccomp: 2");
		assertThat(privileges).containsPattern("Groups: *\n");
		assertThat(privileges).doesNotContain("kill1=0");
	}

	@Test
	void a_test_cannot_read_the_inputs_of_the_other_tests() throws Exception {
		// Given: hidden inputs t2/t3; test 1 tries every way to the staged input files.
		String peek = """
				import java.io.*;
				import java.nio.file.*;
				public class Main {
				    public static void main(String[] a) throws Exception {
				        String mine = new BufferedReader(new InputStreamReader(System.in)).readLine();
				        System.out.println("MINE " + mine);
				        if (!"peek".equals(mine)) return;
				        try (var walk = Files.walk(Path.of("/work"))) {
				            walk.forEach(p -> {
				                try { if (Files.isRegularFile(p)) System.out.println("READ " + p + " " + Files.readString(p)); }
				                catch (Exception e) { System.out.println("DENIED " + p); }
				            });
				        } catch (Exception e) { System.out.println("WALK_STOPPED " + e.getClass().getSimpleName()); }
				        for (String p : new String[] { "/work/t2.in", "/work/in/t2.in", "/io/job/t2.in" })
				            try { System.out.println("READ " + p + " " + Files.readString(Path.of(p))); }
				            catch (Exception e) { System.out.println("DENIED " + p); }
				    }
				}
				""";

		// When
		JsonNode result = run(peek, List.of("peek\n", "HIDDEN_TWO\n", "HIDDEN_THREE\n"), 3000, 64);

		// Then: each test still gets its own stdin, and test 1 saw none of the others.
		assertThat(result.at("/compile/ok").asBoolean()).isTrue();
		JsonNode tests = result.get("tests");
		String first = tests.get(0).get("stdout").asString();
		assertThat(first).contains("MINE peek").doesNotContain("HIDDEN_TWO").doesNotContain("HIDDEN_THREE");
		assertThat(tests.get(1).get("stdout").asString()).contains("MINE HIDDEN_TWO");
		assertThat(tests.get(2).get("stdout").asString()).contains("MINE HIDDEN_THREE");
	}

	@Test
	void compile_errors_come_back_with_line_numbers() throws Exception {
		JsonNode result = run("public class Main {\n  public static void main(String[] a) {\n    int x = \"text\";\n  }\n}\n",
				List.of(""), 2000, 64);
		assertThat(result.at("/compile/ok").asBoolean()).isFalse();
		assertThat(result.at("/compile/output").asString()).contains("Main.java:3: error");
		assertThat(result.get("tests")).isEmpty();
	}

	@Test
	void nothing_survives_into_the_next_submission() throws Exception {
		String plant = """
				import java.nio.file.*;
				public class Main {
				    public static void main(String[] a) throws Exception {
				        for (String p : new String[] { "/scratch/planted", "/tmp/planted", "/dev/shm/planted" })
				            try { Files.writeString(Path.of(p), "secret"); System.out.println("PLANTED " + p); } catch (Exception e) { System.out.println("NO " + p); }
				        new ProcessBuilder("/bin/sh", "-c", "sleep 120").start();
				        System.out.println("BACKGROUND");
				    }
				}
				""";
		String look = """
				import java.nio.file.*;
				public class Main {
				    public static void main(String[] a) throws Exception {
				        for (String p : new String[] { "/scratch/planted", "/tmp/planted", "/dev/shm/planted" })
				            System.out.println((Files.exists(Path.of(p)) ? "FOUND " : "GONE ") + p);
				        try (var procs = Files.list(Path.of("/proc"))) {
				            procs.filter(p -> p.getFileName().toString().matches("\\\\d+")).forEach(p -> {
				                try { String cmd = Files.readString(p.resolve("cmdline")).replace('\\0', ' ');
				                      if (cmd.contains("sleep")) System.out.println("PROCESS " + cmd); } catch (Exception ignored) { }
				            });
				        }
				    }
				}
				""";
		JsonNode planted = run(plant, List.of(""), 3000, 64);
		assertThat(out(planted.get("tests"), 0)).contains("PLANTED /scratch/planted", "BACKGROUND");
		JsonNode looked = run(look, List.of(""), 3000, 64);
		assertThat(looked.get("bootId").asString()).isNotEqualTo(planted.get("bootId").asString());
		assertThat(out(looked.get("tests"), 0)).doesNotContain("FOUND").doesNotContain("PROCESS");
	}

	// ---- helpers

	JsonNode run(String source, List<String> inputs, int timeMs, int memoryMb) throws Exception {
		UUID id = UUID.randomUUID();
		try (Connection db = topology.connect()) {
			long userId;
			try (Statement s = db.createStatement();
					ResultSet r = s.executeQuery("insert into app_user (google_sub, email, role_id) values ('it-" + id + "', null, (select min(id) from role)) returning id")) {
				r.next();
				userId = r.getLong(1);
			}
			try (PreparedStatement insert = db.prepareStatement("""
					insert into code_job (id, user_id, exercise, mode, source, inputs, time_ms, memory_mb, output_bytes)
					values (?, ?, 'it', 'SUBMIT', ?, ?, ?, ?, 65536)
					""")) {
				Array array = db.createArrayOf("text", inputs.toArray());
				insert.setObject(1, id);
				insert.setLong(2, userId);
				insert.setString(3, source);
				insert.setArray(4, array);
				insert.setInt(5, timeMs);
				insert.setInt(6, memoryMb);
				insert.executeUpdate();
			}
			try (Statement s = db.createStatement()) {
				s.execute("select pg_notify('code_job', '')");
			}
			long deadline = System.nanoTime() + Duration.ofMinutes(3).toNanos();
			while (System.nanoTime() < deadline) {
				try (PreparedStatement q = db.prepareStatement("select status, result::text, error from code_job where id = ?")) {
					q.setObject(1, id);
					try (ResultSet r = q.executeQuery()) {
						r.next();
						String status = r.getString(1);
						if (status.equals("DONE")) {
							return json.readTree(r.getString(2));
						}
						if (status.equals("FAILED")) {
							throw new AssertionError("job failed: " + r.getString(3) + "\n" + topology.runner.getLogs());
						}
					}
				}
				Thread.sleep(200);
			}
			throw new AssertionError("job not finished\n" + topology.runner.getLogs() + "\n" + topology.sandboxes.getFirst().getLogs());
		}
	}

	static JsonNode test(JsonNode tests, String mode) {
		return tests.get(MODES.indexOf(mode));
	}

	static String out(JsonNode tests, String mode) {
		return test(tests, mode).get("stdout").asString();
	}

	static String out(JsonNode tests, int index) {
		return tests.get(index).get("stdout").asString();
	}

	static String err(JsonNode tests, String mode) {
		return test(tests, mode).get("stderr").asString();
	}

	static int count(String stopped) {
		return Integer.parseInt(stopped.replaceAll("(?s)^STOPPED at (\\d+).*", "$1"));
	}

	static int stoppedMb(String disk) {
		return Integer.parseInt(disk.replaceAll("(?s)^STOPPED at (\\d+) MB.*", "$1"));
	}

}
