package com.vinhnq.api.incidentlab.application;

import com.vinhnq.api.incidentlab.domain.IncidentLab;
import com.vinhnq.api.incidentlab.domain.Text;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Incident labs, read once from {@code classpath:incident-labs/<slug>/}:
 *
 * <pre>
 *   lab.json                 order, level, minutes, service, title, summary, alert, files [{path, editable}],
 *                            checks [{id, title}], timeLimitMs, memoryMb, rootCause {question, options [{id, text,
 *                            wrong}], correct, explanation}, hints (3), related [{ref, title}]  (every text is
 *                            {vi, en}; wrong = why that option is not the cause, on every option but the correct one)
 *   code/&lt;path&gt;              the service as the member gets it (bug included)
 *   solution/&lt;path&gt;          the reference fix of the editable files it changes
 *   harness/Main.java        hidden checks (one per sandbox test), see VerifyGrader
 *   postmortem.vi|en.md      shown once the attempt is over
 *   metrics.json, logs.json  pre-recorded telemetry (scripts/incident-labs/generate.mjs)
 * </pre>
 * A malformed lab fails startup (and IncidentLabContentTest), never a request.
 */
@Component
public class IncidentLabCatalog {

	static final Pattern SLUG = Pattern.compile("[a-z0-9-]{3,60}");

	static final Pattern ID = Pattern.compile("[a-z0-9-]{1,20}");

	static final Pattern PATH = Pattern.compile("[A-Za-z0-9_./-]{1,160}\\.java");

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final List<IncidentLab> labs;

	public IncidentLabCatalog() {
		this("classpath*:incident-labs/*/lab.json");
	}

	IncidentLabCatalog(String pattern) {
		List<IncidentLab> loaded = new ArrayList<>();
		try {
			for (Resource json : new PathMatchingResourcePatternResolver().getResources(pattern)) {
				loaded.add(load(json));
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		loaded.sort(Comparator.comparingInt(IncidentLab::order).thenComparing(IncidentLab::slug));
		Set<String> slugs = new HashSet<>();
		for (IncidentLab lab : loaded) {
			require(slugs.add(lab.slug()), lab.slug(), "duplicate slug");
		}
		this.labs = List.copyOf(loaded);
	}

	public List<IncidentLab> all() {
		return labs;
	}

	public Optional<IncidentLab> find(String slug) {
		return labs.stream().filter(l -> l.slug().equals(slug)).findFirst();
	}

	private static IncidentLab load(Resource json) throws IOException {
		Resource dir = json.createRelative("./");
		String slug = slugOf(json);
		require(SLUG.matcher(slug).matches(), slug, "bad slug");
		JsonNode root;
		try (InputStream in = json.getInputStream()) {
			root = JSON.readTree(in);
		}
		List<IncidentLab.LabFile> files = new ArrayList<>();
		Map<String, String> solution = new LinkedHashMap<>();
		for (JsonNode f : root.path("files")) {
			String path = f.path("path").asString();
			require(PATH.matcher(path).matches() && !path.contains(".."), slug, "bad file path " + path);
			boolean editable = f.path("editable").asBoolean(false);
			files.add(new IncidentLab.LabFile(path, editable, read(dir, "code/" + path, slug)));
			Resource fixed = dir.createRelative("solution/" + path);
			if (fixed.exists()) {
				require(editable, slug, "solution changes a read-only file " + path);
				solution.put(path, text(fixed));
			}
		}
		require(files.stream().anyMatch(IncidentLab.LabFile::editable), slug, "no editable file");
		require(!solution.isEmpty(), slug, "no solution file");
		require(files.stream().map(IncidentLab.LabFile::path).distinct().count() == files.size(), slug, "duplicate file");

		List<IncidentLab.Check> checks = new ArrayList<>();
		for (JsonNode c : root.path("checks")) {
			String id = c.path("id").asString();
			require(ID.matcher(id).matches(), slug, "bad check id " + id);
			checks.add(new IncidentLab.Check(id, text(c.path("title"), slug, "check title")));
		}
		require(checks.size() >= 2 && checks.size() <= 5, slug, "2 to 5 checks");
		require(checks.stream().map(IncidentLab.Check::id).distinct().count() == checks.size(), slug, "duplicate check");

		JsonNode rc = root.path("rootCause");
		List<IncidentLab.Option> options = new ArrayList<>();
		for (JsonNode o : rc.path("options")) {
			String id = o.path("id").asString();
			require(ID.matcher(id).matches(), slug, "bad option id " + id);
			boolean isCorrect = id.equals(rc.path("correct").asString());
			require(o.has("wrong") != isCorrect, slug, "every option but the correct one says why it is wrong: " + id);
			options.add(new IncidentLab.Option(id, text(o.path("text"), slug, "option"),
					isCorrect ? null : text(o.path("wrong"), slug, "wrong")));
		}
		IncidentLab.RootCause rootCause = new IncidentLab.RootCause(text(rc.path("question"), slug, "question"), options,
				rc.path("correct").asString(), text(rc.path("explanation"), slug, "explanation"));
		require(options.size() >= 3 && options.size() <= 6, slug, "3 to 6 root-cause options");
		require(options.stream().map(IncidentLab.Option::id).distinct().count() == options.size(), slug, "duplicate option");
		require(rootCause.has(rootCause.correct()), slug, "correct option missing");

		List<Text> hints = new ArrayList<>();
		for (JsonNode h : root.path("hints")) {
			hints.add(text(h, slug, "hint"));
		}
		require(hints.size() == IncidentLab.HINTS, slug, IncidentLab.HINTS + " hints");

		List<IncidentLab.Related> related = new ArrayList<>();
		for (JsonNode r : root.path("related")) {
			related.add(new IncidentLab.Related(r.path("ref").asString(), text(r.path("title"), slug, "related title")));
		}
		require(!related.isEmpty(), slug, "no related question");

		JsonNode a = root.path("alert");
		IncidentLab.Alert alert = new IncidentLab.Alert(text(a.path("title"), slug, "alert title"),
				IncidentLab.Severity.valueOf(a.path("severity").asString()), Instant.parse(a.path("startedAt").asString()),
				text(a.path("symptom"), slug, "symptom"), text(a.path("impact"), slug, "impact"));

		int timeLimitMs = root.path("timeLimitMs").asInt();
		int memoryMb = root.path("memoryMb").asInt();
		require(timeLimitMs >= 1000 && timeLimitMs <= 10_000, slug, "timeLimitMs 1000..10000 (sandbox cap)");
		require(memoryMb >= 32 && memoryMb <= 256, slug, "memoryMb 32..256 (sandbox cap)");
		int minutes = root.path("minutes").asInt();
		require(minutes > 0, slug, "minutes");

		String metrics = read(dir, "metrics.json", slug);
		String logs = read(dir, "logs.json", slug);
		validateTelemetry(slug, JSON.readTree(metrics), JSON.readTree(logs));

		return new IncidentLab(slug, root.path("order").asInt(), IncidentLab.Level.valueOf(root.path("level").asString()),
				minutes, root.path("service").asString(), text(root.path("title"), slug, "title"),
				text(root.path("summary"), slug, "summary"), alert, files, checks, timeLimitMs, memoryMb, rootCause, hints,
				related, new Text(read(dir, "postmortem.vi.md", slug), read(dir, "postmortem.en.md", slug)), solution,
				read(dir, "harness/Main.java", slug), metrics, logs);
	}

	/** Shape only; the numbers are the lab author's job (scripts/incident-labs). */
	static void validateTelemetry(String slug, JsonNode metrics, JsonNode logs) {
		Instant.parse(metrics.path("start").asString());
		Instant.parse(metrics.path("alertAt").asString());
		Instant.parse(metrics.path("incident").path("from").asString());
		Instant.parse(metrics.path("incident").path("to").asString());
		require(metrics.path("stepSec").asInt() > 0, slug, "metrics.stepSec");
		int points = -1;
		require(metrics.path("panels").size() >= 3, slug, "at least 3 metric panels");
		for (JsonNode panel : metrics.path("panels")) {
			text(panel.path("title"), slug, "panel title");
			require(panel.path("series").size() >= 1, slug, "panel without series");
			for (JsonNode series : panel.path("series")) {
				int n = series.path("values").size();
				require(n > 10 && (points < 0 || n == points), slug, "series lengths differ");
				points = n;
			}
		}
		require(logs.path("entries").size() >= 50, slug, "at least 50 log lines");
		String previous = "";
		for (JsonNode entry : logs.path("entries")) {
			String ts = entry.path("ts").asString();
			Instant.parse(ts);
			require(ts.compareTo(previous) >= 0, slug, "log lines out of order at " + ts);
			require(Set.of("DEBUG", "INFO", "WARN", "ERROR").contains(entry.path("level").asString()), slug, "log level");
			previous = ts;
		}
	}

	private static Text text(JsonNode node, String slug, String what) {
		Text text = new Text(node.path("vi").asString(""), node.path("en").asString(""));
		require(text.complete(), slug, what + " needs vi and en");
		return text;
	}

	private static String read(Resource dir, String path, String slug) throws IOException {
		Resource resource = dir.createRelative(path);
		require(resource.exists(), slug, "missing " + path);
		return text(resource);
	}

	private static String text(Resource resource) throws IOException {
		try (InputStream in = resource.getInputStream()) {
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}

	private static String slugOf(Resource json) throws IOException {
		String url = json.getURL().toString();
		String withoutFile = url.substring(0, url.lastIndexOf('/'));
		return withoutFile.substring(withoutFile.lastIndexOf('/') + 1);
	}

	private static void require(boolean ok, String slug, String what) {
		if (!ok) {
			throw new IllegalStateException("Incident lab " + slug + ": " + what);
		}
	}

}
