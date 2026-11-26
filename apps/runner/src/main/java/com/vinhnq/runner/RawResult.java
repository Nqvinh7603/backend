package com.vinhnq.runner;

import java.util.List;

/** Facts reported by the sandbox for one job; the API turns them into verdicts. */
public record RawResult(String bootId, Compile compile, List<Test> tests) {

	public record Compile(boolean ok, long timeMs, boolean timedOut, String output) {
	}

	public record Test(int exit, long timeMs, long memoryKb, boolean timedOut, boolean outputExceeded, String stdout,
			String stderr) {
	}

	public String toJson() {
		StringBuilder json = new StringBuilder(256);
		json.append("{\"bootId\":").append(quote(bootId))
			.append(",\"compile\":{\"ok\":").append(compile.ok())
			.append(",\"timeMs\":").append(compile.timeMs())
			.append(",\"timedOut\":").append(compile.timedOut())
			.append(",\"output\":").append(quote(compile.output()))
			.append("},\"tests\":[");
		for (int i = 0; i < tests.size(); i++) {
			Test t = tests.get(i);
			json.append(i == 0 ? "" : ",")
				.append("{\"exit\":").append(t.exit())
				.append(",\"timeMs\":").append(t.timeMs())
				.append(",\"memoryKb\":").append(t.memoryKb())
				.append(",\"timedOut\":").append(t.timedOut())
				.append(",\"outputExceeded\":").append(t.outputExceeded())
				.append(",\"stdout\":").append(quote(t.stdout()))
				.append(",\"stderr\":").append(quote(t.stderr()))
				.append('}');
		}
		return json.append("]}").toString();
	}

	static String quote(String value) {
		if (value == null) {
			return "null";
		}
		StringBuilder out = new StringBuilder(value.length() + 2).append('"');
		for (int i = 0; i < value.length(); i++) {
			char c = value.charAt(i);
			switch (c) {
				case '"' -> out.append("\\\"");
				case '\\' -> out.append("\\\\");
				case '\n' -> out.append("\\n");
				case '\r' -> out.append("\\r");
				case '\t' -> out.append("\\t");
				default -> {
					if (c < 0x20 || c == 0x2028 || c == 0x2029 || Character.isSurrogate(c) && !validSurrogate(value, i)) {
						out.append(String.format("\\u%04x", (int) (Character.isSurrogate(c) && !validSurrogate(value, i) ? 0xfffd : c)));
					}
					else {
						out.append(c);
					}
				}
			}
		}
		return out.append('"').toString();
	}

	/** A lone surrogate is invalid in jsonb; a proper pair is kept. */
	private static boolean validSurrogate(String s, int i) {
		char c = s.charAt(i);
		if (Character.isHighSurrogate(c)) {
			return i + 1 < s.length() && Character.isLowSurrogate(s.charAt(i + 1));
		}
		return i > 0 && Character.isHighSurrogate(s.charAt(i - 1));
	}

}
