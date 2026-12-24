package com.vinhnq.api.reviewpr.application;

import com.vinhnq.api.reviewpr.domain.DiffLine;
import com.vinhnq.api.reviewpr.domain.ReviewCategory;
import com.vinhnq.api.reviewpr.domain.ReviewExercise;
import com.vinhnq.api.reviewpr.domain.ReviewGrader;
import com.vinhnq.api.reviewpr.domain.Severity;
import com.vinhnq.api.reviewpr.domain.Text;
import com.vinhnq.api.reviewpr.domain.UnifiedDiff;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * "Review an AI-written PR" exercises, read once from {@code classpath:review-pr/<slug>/}:
 *
 * <pre>
 *   exercise.json        order, level, topic, minutes, title.vi|en, pr {number, branch, base, author, commit},
 *                        files (paths, in display order), issues [{id, categories, severity, fixFile, related}],
 *                        cleared [{id: "ok-…", why.vi|en}] (lines that look wrong but are right: a learner who flags
 *                        them reads why)
 *   pr.vi.md, pr.en.md   the PR description the "agent" wrote
 *   review.vi.md, review.en.md  the model "senior review" of the whole PR (shown after submitting)
 *   after/&lt;path&gt;         new version of each file; a trailing {@code //#id} (Java) or {@code ##id} (YAML) marks
 *                        the lines of issue (or cleared spot) {@code id} and is stripped before anything is shown;
 *                        {@code //#+id} marks other lines where a finding about {@code id} counts too
 *   before/&lt;path&gt;        old version (absent: the PR adds the file)
 *   explain/&lt;id&gt;.vi|en.md  "# title" line, then the explanation
 *   fix/&lt;id&gt;.&lt;ext&gt;        the corrected code
 *   support/...          sources that only make the exercise compile (ReviewPrContentTest), never shown
 * </pre>
 * A malformed exercise fails startup (and ReviewPrContentTest), never a request.
 */
@Component
public class ReviewPrCatalog {

	static final Pattern MARKER = Pattern.compile("\\s*(?://|#)#(\\+?[a-z0-9-]+(?:,\\+?[a-z0-9-]+)*)\\s*$");

	static final Set<String> TOPICS = Set.of("jpa-hibernate", "transactions", "security", "concurrency",
			"caching-redis", "messaging-kafka", "java-core", "spring-boot", "sql-queries", "web-api", "performance",
			"error-handling", "ai-pitfalls");

	/** A reason on a false alarm: one or two sentences. */
	static final int MAX_WHY = 260;

	/** Files per PR: enough for a service + entity + config, small enough to review in one sitting. */
	static final int MAX_FILES = 4;

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final List<ReviewExercise> exercises;

	public ReviewPrCatalog() {
		this("classpath*:review-pr/*/exercise.json");
	}

	ReviewPrCatalog(String pattern) {
		List<ReviewExercise> loaded = new ArrayList<>();
		try {
			for (Resource json : new PathMatchingResourcePatternResolver().getResources(pattern)) {
				loaded.add(load(json));
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		loaded.sort(Comparator.comparingInt(ReviewExercise::order).thenComparing(ReviewExercise::slug));
		Set<String> slugs = new HashSet<>();
		for (ReviewExercise e : loaded) {
			require(slugs.add(e.slug()), e.slug(), "duplicate slug");
		}
		this.exercises = List.copyOf(loaded);
	}

	public List<ReviewExercise> all() {
		return exercises;
	}

	public Optional<ReviewExercise> find(String slug) {
		return exercises.stream().filter(e -> e.slug().equals(slug)).findFirst();
	}

	private static ReviewExercise load(Resource json) throws IOException {
		Resource dir = json.createRelative("./");
		String slug = slugOf(json);
		require(slug.matches("[a-z0-9]+(-[a-z0-9]+)*"), slug, "slug must be kebab-case");
		JsonNode root;
		try (InputStream in = json.getInputStream()) {
			root = JSON.readTree(in);
		}
		ReviewExercise.Level level = ReviewExercise.Level.valueOf(text(root, "level", slug).toUpperCase(Locale.ROOT));
		String topic = text(root, "topic", slug);
		require(TOPICS.contains(topic), slug, "unknown topic " + topic);
		int minutes = root.path("minutes").asInt(0);
		require(minutes > 0 && minutes <= 60, slug, "minutes must be 1..60");
		Text title = localized(root.path("title"), slug, "title");

		JsonNode pr = root.path("pr");
		Text body = new Text(read(dir, "pr.vi.md", slug).strip(), read(dir, "pr.en.md", slug).strip());
		require(body.complete(), slug, "PR description needs vi and en");
		ReviewExercise.PullRequest pullRequest = new ReviewExercise.PullRequest(pr.path("number").asInt(),
				text(pr, "branch", slug), text(pr, "base", slug), text(pr, "author", slug), text(pr, "commit", slug),
				body);

		// Files: diff of before/after with the markers stripped; markers become issue locations.
		Map<String, Map<String, TreeMap<Integer, Boolean>>> marked = new LinkedHashMap<>();
		List<ReviewExercise.ReviewFile> files = new ArrayList<>();
		for (JsonNode node : root.path("files")) {
			String path = node.asString();
			require(path.matches("[A-Za-z0-9_./-]+") && !path.contains(".."), slug, "bad file path " + path);
			List<String> after = new ArrayList<>(read(dir, "after/" + path, slug).lines().toList());
			for (int i = 0; i < after.size(); i++) {
				Matcher m = MARKER.matcher(after.get(i));
				if (m.find()) {
					for (String id : m.group(1).split(",")) {
						marked.computeIfAbsent(id, k -> new LinkedHashMap<>())
							.computeIfAbsent(path, k -> new TreeMap<>())
							.put(i + 1, true);
					}
					after.set(i, after.get(i).substring(0, m.start()));
				}
			}
			Resource beforeResource = dir.createRelative("before/" + path);
			boolean added = !beforeResource.exists();
			List<String> before = added ? List.of() : read(dir, "before/" + path, slug).lines().toList();
			List<DiffLine> lines = UnifiedDiff.of(before, after);
			int additions = (int) lines.stream().filter(l -> l.kind() == DiffLine.Kind.ADD).count();
			int deletions = (int) lines.stream().filter(l -> l.kind() == DiffLine.Kind.DEL).count();
			require(additions + deletions > 0, slug, path + " has no change");
			files.add(new ReviewExercise.ReviewFile(path, language(path), added, additions, deletions, after.size(),
					lines));
		}
		require(!files.isEmpty() && files.size() <= MAX_FILES, slug, "1 to " + MAX_FILES + " files");

		List<ReviewExercise.PlantedIssue> issues = new ArrayList<>();
		for (JsonNode node : root.path("issues")) {
			String id = text(node, "id", slug);
			List<ReviewCategory> categories = new ArrayList<>();
			for (JsonNode c : node.path("categories")) {
				categories.add(ReviewCategory.fromKey(c.asString())
					.orElseThrow(() -> invalid(slug, "unknown category " + c.asString())));
			}
			require(!categories.isEmpty(), slug, id + ": categories required");
			require(!categories.contains(ReviewCategory.NIT), slug, id + ": a planted issue is never a NIT");
			Severity severity = Severity.fromKey(node.path("severity").asString(null))
				.orElseThrow(() -> invalid(slug, id + ": severity is HIGH|MEDIUM|LOW"));
			Map<String, TreeMap<Integer, Boolean>> where = marked.remove(id);
			require(where != null, slug, id + ": no //#" + id + " marker in any file");
			List<ReviewExercise.Location> locations = new ArrayList<>();
			where.forEach((path, lineSet) -> {
				ReviewExercise.ReviewFile file = files.stream().filter(f -> f.path().equals(path)).findFirst().orElseThrow();
				for (int line : lineSet.keySet()) {
					require(isAdded(file, line), slug, id + ": marker on " + path + ":" + line + " is not a changed line");
				}
				locations.addAll(runs(path, lineSet.keySet().stream().toList()));
			});
			List<ReviewExercise.Location> also = new ArrayList<>();
			Optional.ofNullable(marked.remove("+" + id))
				.ifPresent(at -> at.forEach((path, lineSet) -> also.addAll(runs(path, lineSet.keySet().stream().toList()))));
			String[] explainVi = splitTitle(read(dir, "explain/" + id + ".vi.md", slug), slug, id);
			String[] explainEn = splitTitle(read(dir, "explain/" + id + ".en.md", slug), slug, id);
			String fixFile = text(node, "fixFile", slug);
			String fix = read(dir, "fix/" + id + "." + extension(fixFile), slug).stripTrailing();
			List<ReviewExercise.RelatedQuestion> related = new ArrayList<>();
			for (JsonNode r : node.path("related")) {
				String ref = text(r, "ref", slug);
				require(ref.matches("[a-z0-9-]+/[a-z0-9-]+"), slug, "related ref must be <topic>/<slug>: " + ref);
				related.add(new ReviewExercise.RelatedQuestion(ref, localized(r.path("title"), slug, "related title")));
			}
			require(!related.isEmpty(), slug, id + ": at least one related interview question");
			issues.add(new ReviewExercise.PlantedIssue(id, List.copyOf(categories), severity, List.copyOf(locations),
					List.copyOf(also), new Text(explainVi[0], explainEn[0]), new Text(explainVi[1], explainEn[1]), fixFile, fix,
					List.copyOf(related)));
		}
		List<ReviewExercise.Cleared> cleared = cleared(root.path("cleared"), marked, issues, slug);
		require(marked.isEmpty(), slug, "markers without an issue: " + marked.keySet());
		require(issues.size() >= 2 && issues.size() <= 5, slug, "2 to 5 issues");
		require(issues.stream().map(ReviewExercise.PlantedIssue::id).distinct().count() == issues.size(), slug,
				"duplicate issue id");
		Text seniorReview = new Text(read(dir, "review.vi.md", slug).strip(), read(dir, "review.en.md", slug).strip());
		require(seniorReview.complete(), slug, "senior review needs vi and en");
		return new ReviewExercise(slug, root.path("order").asInt(), level, topic, minutes, title, pullRequest,
				List.copyOf(files), List.copyOf(issues), cleared, seniorReview);
	}

	/** Spots that look wrong but are right. A mark that could hit an issue is never a false alarm, so they stay apart. */
	private static List<ReviewExercise.Cleared> cleared(JsonNode nodes,
			Map<String, Map<String, TreeMap<Integer, Boolean>>> marked, List<ReviewExercise.PlantedIssue> issues,
			String slug) {
		List<ReviewExercise.Cleared> out = new ArrayList<>();
		for (JsonNode node : nodes) {
			String id = text(node, "id", slug);
			require(id.startsWith("ok-"), slug, id + ": a cleared spot is named ok-…");
			Map<String, TreeMap<Integer, Boolean>> where = marked.remove(id);
			require(where != null, slug, id + ": no //#" + id + " marker in any file");
			List<ReviewExercise.Location> locations = new ArrayList<>();
			where.forEach((path, lineSet) -> locations.addAll(runs(path, lineSet.keySet().stream().toList())));
			for (ReviewExercise.Location l : locations) {
				require(issues.stream()
					.noneMatch(issue -> issue.isAt(l.file(), l.from(), l.to(), ReviewGrader.TOLERANCE)), slug,
						id + ": touches a planted issue at " + l.file() + ":" + l.from());
			}
			Text why = localized(node.path("why"), slug, id + " why");
			require(why.vi().length() <= MAX_WHY && why.en().length() <= MAX_WHY, slug, id + ": why is too long");
			out.add(new ReviewExercise.Cleared(id, List.copyOf(locations), why));
		}
		require(!out.isEmpty(), slug, "at least one cleared spot: say why a line people suspect is right");
		return List.copyOf(out);
	}

	private static boolean isAdded(ReviewExercise.ReviewFile file, int line) {
		return file.lines()
			.stream()
			.anyMatch(l -> l.kind() == DiffLine.Kind.ADD && l.newLine() != null && l.newLine() == line);
	}

	/** Consecutive marked lines form one location; a gap starts a new one. */
	private static List<ReviewExercise.Location> runs(String path, List<Integer> lines) {
		List<ReviewExercise.Location> out = new ArrayList<>();
		int from = lines.getFirst();
		int to = from;
		for (int line : lines.subList(1, lines.size())) {
			if (line == to + 1) {
				to = line;
			}
			else {
				out.add(new ReviewExercise.Location(path, from, to));
				from = line;
				to = line;
			}
		}
		out.add(new ReviewExercise.Location(path, from, to));
		return out;
	}

	private static String[] splitTitle(String markdown, String slug, String id) {
		String text = markdown.strip();
		require(text.startsWith("# "), slug, id + ": explanation must start with '# title'");
		int end = text.indexOf('\n');
		require(end > 0, slug, id + ": explanation body missing");
		String body = text.substring(end + 1).strip();
		require(!body.isEmpty(), slug, id + ": explanation body missing");
		return new String[] { text.substring(2, end).strip(), body };
	}

	static String language(String path) {
		String ext = extension(path);
		return switch (ext) {
			case "java" -> "java";
			case "yml", "yaml" -> "yaml";
			case "sql" -> "sql";
			case "properties" -> "properties";
			default -> "text";
		};
	}

	private static String extension(String path) {
		int dot = path.lastIndexOf('.');
		return dot < 0 ? "" : path.substring(dot + 1);
	}

	private static String slugOf(Resource json) throws IOException {
		String url = json.getURL().toString();
		String dir = url.substring(0, url.lastIndexOf('/'));
		return dir.substring(dir.lastIndexOf('/') + 1);
	}

	private static String read(Resource dir, String relative, String slug) throws IOException {
		Resource r = dir.createRelative(relative);
		require(r.exists(), slug, "missing " + relative);
		try (InputStream in = r.getInputStream()) {
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}

	private static Text localized(JsonNode node, String slug, String what) {
		Text text = new Text(node.path("vi").asString(""), node.path("en").asString(""));
		require(text.complete(), slug, what + " needs vi and en");
		return text;
	}

	private static String text(JsonNode node, String field, String slug) {
		String value = node.path(field).asString("");
		require(!value.isBlank(), slug, field + " is required");
		return value;
	}

	private static void require(boolean condition, String slug, String message) {
		if (!condition) {
			throw invalid(slug, message);
		}
	}

	private static IllegalStateException invalid(String slug, String message) {
		return new IllegalStateException("review-pr/" + slug + ": " + message);
	}

}
