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
		JsonNode trace = JSON.readTree(raw(source, stdin, budgetMs));
		// Mọi chương trình trong test đều phải chèn được đầy đủ; "partial" nghĩa là đã phải lùi về mức thấp hơn.
		if (trace.has("partial")) {
			throw new AssertionError("tracer fell back to a lower instrumentation level");
		}
		return trace;
	}

	/** Đúng những byte tracer in ra stdout. */
	static String raw(String source, String stdin, long budgetMs) throws Exception {
		List<String> command = new ArrayList<>(sandboxJvm());
		command.add("-Dtrace.budgetMs=" + budgetMs);
		command.add("-cp");
		command.add(new File(Tracer.class.getProtectionDomain().getCodeSource().getLocation().toURI()).getPath());
		command.add(Tracer.class.getName());
		return exec(command, stdin(source, stdin));
	}

	private static String text(JsonNode value) {
		return value.isNull() ? "null" : value.isNumber() ? "#" + value.asInt() : value.asString();
	}

	/** Giá trị cuối cùng đã ghi cho biến {@code name} (chữ như trình duyệt hiện; object là {@code #id}), hoặc null. */
	static String last(JsonNode trace, String name) {
		String value = null;
		for (JsonNode step : trace.get("steps")) {
			for (String list : List.of("v", "u")) {
				for (JsonNode pair : step.path(list)) {
					if (pair.get(0).asString().equals(name)) {
						value = text(pair.get(1));
					}
				}
			}
		}
		return value;
	}

	/** Giá trị cuối cùng của biến static (hoặc biến ngoài hàm của file chỉ có hàm) {@code name}. */
	static String lastStatic(JsonNode trace, String name) {
		String value = null;
		for (JsonNode step : trace.get("steps")) {
			for (JsonNode pair : step.path("s")) {
				if (pair.get(0).asString().equals(name)) {
					value = text(pair.get(1));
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

	/** Các bước mở một ngăn mới của hàm {@code method} (tên như bài học viết: {@code tong()}). */
	static List<JsonNode> calls(JsonNode trace, String method) {
		List<JsonNode> calls = new ArrayList<>();
		for (JsonNode step : trace.get("steps")) {
			if (step.path("m").asString("").equals(method)) {
				calls.add(step);
			}
		}
		return calls;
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
