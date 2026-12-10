package com.vinhnq.api.incidentlab.domain;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The sandbox compiles exactly one file, {@code Main.java}, in the unnamed package (apps/sandbox). A lab's service is
 * shown as a normal multi-file project with packages, so this turns the files into one compilation unit:
 * <ul>
 * <li>{@code package} lines are dropped and imports of the lab's own packages too (everything ends up in one
 * package); other imports are hoisted to the top, once each;</li>
 * <li>fully qualified names of the lab's own classes ({@code com.shop.infra.db.Foo}) lose their package;</li>
 * <li>{@code public} is dropped from top-level types (one file may hold one public type), except in units marked
 * {@code keepPublic} (the harness' {@code public class Main});</li>
 * <li>every output line remembers where it came from, so compiler errors point at the member's file and line.</li>
 * </ul>
 * Convention for lab sources (checked by IncidentLabContentTest): top-level declarations start at column 0, nested ones
 * are indented, no static imports of the lab's own classes, simple class names unique across the lab.
 * Pure java.base on purpose: scripts/incident-labs/check.sh compiles it with plain javac.
 */
public final class SourceAssembler {

	private static final Pattern PACKAGE = Pattern.compile("^\\s*package\\s+([\\w.]+)\\s*;\\s*$");

	private static final Pattern IMPORT = Pattern.compile("^\\s*import\\s+(static\\s+)?([\\w.]+?)(\\.\\*)?\\s*;\\s*$");

	private static final Pattern TOP_LEVEL_PUBLIC = Pattern.compile(
			"^public\\s+(?=(?:(?:final|abstract|sealed|non-sealed|strictfp)\\s+)*(?:class|interface|record|enum|@interface)\\b)");

	private SourceAssembler() {
	}

	/** One source file. {@code hidden}: never shown to the member (errors in it are reported without its text). */
	public record Unit(String path, String content, boolean hidden, boolean keepPublic) {
	}

	/** Where an output line came from (1-based line in {@code path}). */
	public record Origin(String path, int line, boolean hidden) {
	}

	public record Assembled(String source, List<Origin> lines) {

		public Assembled {
			lines = List.copyOf(lines);
		}

		/** The origin of a 1-based line of {@link #source}. */
		public Optional<Origin> origin(int line) {
			return line >= 1 && line <= lines.size() ? Optional.of(lines.get(line - 1)) : Optional.empty();
		}

	}

	public static Assembled assemble(List<Unit> units) {
		Set<String> ownPackages = new LinkedHashSet<>();
		for (Unit unit : units) {
			for (String line : lines(unit.content())) {
				Matcher m = PACKAGE.matcher(line);
				if (m.matches()) {
					ownPackages.add(m.group(1));
					break;
				}
			}
		}
		Pattern qualified = qualifiedNames(ownPackages);
		List<String> importText = new ArrayList<>();
		List<Origin> importOrigins = new ArrayList<>();
		Set<String> seenImports = new LinkedHashSet<>();
		List<String> body = new ArrayList<>();
		List<Origin> bodyOrigins = new ArrayList<>();
		for (Unit unit : units) {
			String[] lines = lines(unit.content());
			boolean header = true;
			boolean inComment = false;
			for (int i = 0; i < lines.length; i++) {
				String line = lines[i];
				Origin origin = new Origin(unit.path(), i + 1, unit.hidden());
				String trimmed = line.strip();
				if (header) {
					if (inComment) {
						inComment = !trimmed.contains("*/");
					}
					else if (trimmed.startsWith("/*")) {
						inComment = !trimmed.contains("*/");
					}
					else if (PACKAGE.matcher(line).matches()) {
						continue;
					}
					else if (IMPORT.matcher(line).matches()) {
						Matcher m = IMPORT.matcher(line);
						m.matches();
						if (m.group(1) == null && ownPackages.contains(importedPackage(m.group(2), m.group(3) != null))) {
							continue;
						}
						String normalized = trimmed.replaceAll("\\s+", " ");
						if (seenImports.add(normalized)) {
							importText.add(normalized);
							importOrigins.add(origin);
						}
						continue;
					}
					else if (!trimmed.isEmpty() && !trimmed.startsWith("//") && !trimmed.startsWith("@")) {
						header = false;
					}
				}
				String unqualified = qualified == null ? line : qualified.matcher(line).replaceAll("");
				body.add(unit.keepPublic() ? unqualified : TOP_LEVEL_PUBLIC.matcher(unqualified).replaceFirst(""));
				bodyOrigins.add(origin);
			}
		}
		StringBuilder source = new StringBuilder();
		List<Origin> origins = new ArrayList<>(importOrigins);
		for (String line : importText) {
			source.append(line).append('\n');
		}
		for (String line : body) {
			source.append(line).append('\n');
		}
		origins.addAll(bodyOrigins);
		return new Assembled(source.toString(), origins);
	}

	/** Matches {@code <own package>.} right before a type name (capitalised), longest package first. */
	static Pattern qualifiedNames(Set<String> ownPackages) {
		if (ownPackages.isEmpty()) {
			return null;
		}
		List<String> sorted = new ArrayList<>(ownPackages);
		sorted.sort((a, b) -> b.length() - a.length());
		StringBuilder alternatives = new StringBuilder();
		for (String p : sorted) {
			alternatives.append(alternatives.isEmpty() ? "" : "|").append(Pattern.quote(p));
		}
		return Pattern.compile("(?<![\\w.])(?:" + alternatives + ")\\.(?=[A-Z])");
	}

	/** {@code a.b.C} → {@code a.b}; {@code a.b.*} → {@code a.b}. */
	static String importedPackage(String name, boolean wildcard) {
		if (wildcard) {
			return name;
		}
		int dot = name.lastIndexOf('.');
		return dot < 0 ? "" : name.substring(0, dot);
	}

	private static String[] lines(String content) {
		return content.replace("\r\n", "\n").split("\n", -1);
	}

}
