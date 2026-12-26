package com.vinhnq.api.course.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * What anyone may read of a paid chapter (owner decision 26/12/2026): the text up to its second numbered heading, which
 * states the problem, and the first interview question with its answer. Nothing else: when a heading is missing that
 * part is empty, never the rest of the chapter.
 */
public record ChapterPreview(String opening, String question, Map<String, String> diagrams) {

	private static final String QUESTIONS = "## Người phỏng vấn hỏi";

	private static final Pattern SECOND = Pattern.compile("^## 2\\. .*");

	private static final Pattern FENCE = Pattern.compile("^ {0,3}(`{3,}|~{3,}).*");

	public static ChapterPreview of(Chapter chapter) {
		List<String> lines = chapter.body().replace("\r\n", "\n").lines().toList();
		int second = -1;
		int questions = -1;
		int first = -1;
		int end = lines.size();
		Map<String, String> diagrams = new HashMap<>();
		String fence = null;
		StringBuilder mermaid = null;
		for (int i = 0; i < lines.size(); i++) {
			String line = lines.get(i);
			if (fence != null) {
				if (line.strip().startsWith(fence) && line.strip().chars().allMatch(c -> c == '`' || c == '~')) {
					fence = null;
					if (mermaid != null && second < 0) {
						String key = diagramKey(mermaid.toString());
						if (chapter.diagrams().containsKey(key)) {
							diagrams.put(key, chapter.diagrams().get(key));
						}
					}
					mermaid = null;
				}
				else if (mermaid != null) {
					mermaid.append(line).append('\n');
				}
				continue;
			}
			var opened = FENCE.matcher(line);
			if (opened.matches()) {
				fence = opened.group(1);
				mermaid = line.strip().equals(fence + "mermaid") ? new StringBuilder() : null;
			}
			else if (second < 0 && SECOND.matcher(line).matches()) {
				second = i;
			}
			else if (questions < 0 && line.strip().equals(QUESTIONS)) {
				questions = i;
			}
			else if (questions >= 0 && first < 0 && line.startsWith("### ")) {
				first = i;
			}
			else if (first >= 0 && (line.startsWith("### ") || line.startsWith("## "))) {
				end = i;
				break;
			}
		}
		return new ChapterPreview(second < 0 ? "" : join(lines, 0, second), first < 0 ? "" : join(lines, first, end),
				second < 0 ? Map.of() : Map.copyOf(diagrams));
	}

	private static String join(List<String> lines, int from, int to) {
		return String.join("\n", lines.subList(from, to)).strip();
	}

	/** Same key as apps/web/src/features/posts/diagram-key.ts (render version 1). */
	static String diagramKey(String source) {
		String clean = source.replaceAll("(?m)[ \\t]+$", "").strip();
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest(("v1\n" + clean).getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash).substring(0, 16);
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

}
