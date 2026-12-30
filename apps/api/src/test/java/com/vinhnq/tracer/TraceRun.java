package com.vinhnq.tracer;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Chạy tracer trong một JVM con với đúng các cờ của sandbox (apps/sandbox/src/Worker.java). */
public final class TraceRun {

	static final JsonMapper JSON = JsonMapper.builder().build();

	private TraceRun() {
	}

	/** Các cờ JVM mà Worker dùng cho bài chạy, với {@code -Xmx} của job trace. */
	public static List<String> sandboxJvm() {
		return List.of(Path.of(System.getProperty("java.home"), "bin", "java").toString(), "-Xmx192m", "-Xms8m", "-Xss4m",
				"-XX:MaxMetaspaceSize=48m", "-XX:MaxDirectMemorySize=8m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1",
				"-XX:CICompilerCount=1", "-XX:-UsePerfData", "-Xshare:auto");
	}

	public static byte[] stdin(String source, String stdin) {
		byte[] code = source.getBytes(StandardCharsets.UTF_8);
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		bytes.writeBytes((code.length + "\n").getBytes(StandardCharsets.US_ASCII));
		bytes.writeBytes(code);
		bytes.writeBytes(stdin.getBytes(StandardCharsets.UTF_8));
		return bytes.toByteArray();
	}

	public static String exec(List<String> command, byte[] stdin) throws Exception {
		Process process = new ProcessBuilder(command).redirectError(ProcessBuilder.Redirect.INHERIT).start();
		try (OutputStream out = process.getOutputStream()) {
			out.write(stdin);
		}
		byte[] stdout = process.getInputStream().readAllBytes();
		if (!process.waitFor(30, TimeUnit.SECONDS)) {
			process.destroyForcibly();
			throw new IllegalStateException("tracer did not exit");
		}
		return new String(stdout, StandardCharsets.UTF_8);
	}

	static JsonNode run(String source) throws Exception {
		return run(source, "", 8_000);
	}

	static JsonNode run(String source, String stdin, long budgetMs) throws Exception {
		List<String> command = new ArrayList<>(sandboxJvm());
		command.add("-Dtrace.budgetMs=" + budgetMs);
		command.add("-cp");
		command.add(new File(Tracer.class.getProtectionDomain().getCodeSource().getLocation().toURI()).getPath());
		command.add(Tracer.class.getName());
		return JSON.readTree(exec(command, stdin(source, stdin)));
	}

	/** Giá trị cuối cùng đã ghi cho biến {@code name} (chữ như trình duyệt hiện), hoặc null. */
	static String last(JsonNode trace, String name) {
		String value = null;
		for (JsonNode step : trace.get("steps")) {
			for (JsonNode pair : step.path("v")) {
				if (pair.get(0).asString().equals(name)) {
					value = pair.get(1).isNull() ? "null" : pair.get(1).isNumber() ? "#" + pair.get(1).asInt() : pair.get(1).asString();
				}
			}
		}
		return value;
	}

	static String output(JsonNode trace) {
		StringBuilder text = new StringBuilder();
		for (JsonNode step : trace.get("steps")) {
			text.append(step.path("o").asString(""));
		}
		return text.toString();
	}

	static List<Integer> lines(JsonNode trace) {
		List<Integer> lines = new ArrayList<>();
		for (JsonNode step : trace.get("steps")) {
			lines.add(step.get("l").asInt());
		}
		return lines;
	}

	/** Trạng thái mới nhất của object {@code id} trong heap, dạng JSON. */
	static JsonNode object(JsonNode trace, int id) {
		JsonNode found = null;
		for (JsonNode step : trace.get("steps")) {
			for (JsonNode object : step.path("h")) {
				if (object.get("i").asInt() == id) {
					found = object;
				}
			}
		}
		return found;
	}

}
