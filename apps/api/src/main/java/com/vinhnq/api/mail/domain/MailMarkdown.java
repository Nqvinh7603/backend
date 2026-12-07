package com.vinhnq.api.mail.domain;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The small Markdown an admin may write in an announcement email: paragraphs (blank line), lists ({@code - item}),
 * {@code **bold**} and {@code [text](https://…)} links. Everything else is text: raw HTML is escaped, links other than
 * http/https stay plain text. Output is email-safe HTML with inline styles, and the matching plain text.
 */
public final class MailMarkdown {

	private static final Pattern LINK = Pattern.compile("\\[([^\\]\\n]{1,200})\\]\\((https?://[^\\s)]{1,500})\\)");

	private static final Pattern BOLD = Pattern.compile("\\*\\*([^*\\n]{1,300})\\*\\*");

	private static final String P = "<p class=\"fg\" style=\"margin:0 0 16px 0;font-size:16px;line-height:26px;color:#131a2b;\">";

	private static final String UL = "<ul class=\"fg\" style=\"margin:0 0 16px 0;padding-left:22px;font-size:16px;line-height:26px;color:#131a2b;\">";

	private static final String A = "<a href=\"%s\" style=\"color:#1e40af;text-decoration:underline;\">%s</a>";

	private MailMarkdown() {
	}

	public static String html(String markdown) {
		StringBuilder out = new StringBuilder();
		for (List<String> block : blocks(markdown)) {
			if (isList(block)) {
				out.append(UL);
				for (String line : block) {
					out.append("<li style=\"margin:0 0 6px 0;\">").append(inline(line.strip().substring(2).strip())).append("</li>");
				}
				out.append("</ul>");
			}
			else {
				out.append(P).append(String.join("<br>", block.stream().map(l -> inline(l.strip())).toList())).append("</p>");
			}
		}
		return out.toString();
	}

	/** Plain-text part: links become {@code text (url)}, bold markers are dropped. */
	public static String text(String markdown) {
		List<String> parts = new ArrayList<>();
		for (List<String> block : blocks(markdown)) {
			parts.add(String.join("\n", block.stream().map(l -> {
				String line = LINK.matcher(l.strip()).replaceAll(m -> Matcher.quoteReplacement(m.group(1) + " (" + m.group(2) + ")"));
				return BOLD.matcher(line).replaceAll(m -> Matcher.quoteReplacement(m.group(1)));
			}).toList()));
		}
		return String.join("\n\n", parts);
	}

	private static List<List<String>> blocks(String markdown) {
		List<List<String>> blocks = new ArrayList<>();
		List<String> current = new ArrayList<>();
		for (String line : (markdown == null ? "" : markdown.replace("\r", "")).split("\n", -1)) {
			if (line.isBlank()) {
				if (!current.isEmpty()) {
					blocks.add(current);
					current = new ArrayList<>();
				}
			}
			else {
				current.add(line);
			}
		}
		if (!current.isEmpty()) {
			blocks.add(current);
		}
		return blocks;
	}

	private static boolean isList(List<String> block) {
		return block.stream().allMatch(l -> l.strip().startsWith("- "));
	}

	/** Escape first, then turn the (escaped) markers into tags; link targets are escaped as attributes. */
	private static String inline(String raw) {
		StringBuilder out = new StringBuilder();
		Matcher link = LINK.matcher(raw);
		int at = 0;
		while (link.find()) {
			out.append(bold(escape(raw.substring(at, link.start()))));
			out.append(A.formatted(escape(link.group(2)), bold(escape(link.group(1)))));
			at = link.end();
		}
		out.append(bold(escape(raw.substring(at))));
		return out.toString();
	}

	private static String bold(String escaped) {
		return BOLD.matcher(escaped).replaceAll(m -> Matcher.quoteReplacement("<strong>" + m.group(1) + "</strong>"));
	}

	static String escape(String value) {
		StringBuilder out = new StringBuilder(value.length());
		for (char c : value.toCharArray()) {
			switch (c) {
				case '<' -> out.append("&lt;");
				case '>' -> out.append("&gt;");
				case '&' -> out.append("&amp;");
				case '"' -> out.append("&quot;");
				case '\'' -> out.append("&#39;");
				default -> out.append(c);
			}
		}
		return out.toString();
	}

}
