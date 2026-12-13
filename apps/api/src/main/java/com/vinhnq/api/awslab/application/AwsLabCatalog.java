package com.vinhnq.api.awslab.application;

import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.awslab.domain.Text;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * AWS labs, read once from {@code classpath:aws-labs/<slug>/}:
 *
 * <pre>
 *   lab.json                  order, mode (CLI|TERRAFORM), access (FREE|PRO), level, minutes, title, summary, task,
 *                             hints (2-3), takeaway, probes [shell], checks [{id, probe, path, op, value, title,
 *                             explain}]   (every text is {vi, en})
 *   starter.sh | starter.tf   what the editor starts with (must not pass: AwsLabContentTest)
 *   solution.sh | solution.tf the model answer, shown once the member passed
 * </pre>
 * A malformed lab fails startup (and AwsLabContentTest), never a request.
 */
@Component
public class AwsLabCatalog {

	static final Pattern SLUG = Pattern.compile("[a-z0-9-]{3,60}");

	static final Pattern ID = Pattern.compile("[a-z0-9-]{1,30}");

	/** A submission or model answer stays small: the sandbox caps the learner's script at 16 KB. */
	static final int MAX_SCRIPT = 16 * 1024;

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final List<AwsLab> labs;

	public AwsLabCatalog() {
		this("classpath*:aws-labs/*/lab.json");
	}

	AwsLabCatalog(String pattern) {
		List<AwsLab> loaded = new ArrayList<>();
		try {
			for (Resource json : new PathMatchingResourcePatternResolver().getResources(pattern)) {
				loaded.add(load(json));
			}
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		loaded.sort(Comparator.comparingInt(AwsLab::order).thenComparing(AwsLab::slug));
		Set<String> slugs = new HashSet<>();
		for (AwsLab lab : loaded) {
			require(slugs.add(lab.slug()), lab.slug(), "duplicate slug");
		}
		this.labs = List.copyOf(loaded);
	}

	public List<AwsLab> all() {
		return labs;
	}

	public Optional<AwsLab> find(String slug) {
		return labs.stream().filter(l -> l.slug().equals(slug)).findFirst();
	}

	private static AwsLab load(Resource json) throws IOException {
		Resource dir = json.createRelative("./");
		String slug = slugOf(json);
		require(SLUG.matcher(slug).matches(), slug, "bad slug");
		JsonNode root;
		try (InputStream in = json.getInputStream()) {
			root = JSON.readTree(in);
		}
		AwsLab.Mode mode = AwsLab.Mode.valueOf(root.path("mode").asString("CLI").toUpperCase(Locale.ROOT));
		AwsLab.Access access = AwsLab.Access.valueOf(root.path("access").asString("PRO").toUpperCase(Locale.ROOT));
		String ext = mode == AwsLab.Mode.CLI ? ".sh" : ".tf";
		String starter = read(dir, "starter" + ext, slug);
		String solution = read(dir, "solution" + ext, slug);
		require(solution.getBytes(StandardCharsets.UTF_8).length <= MAX_SCRIPT, slug, "solution too large");

		List<String> probes = new ArrayList<>();
		for (JsonNode p : root.path("probes")) {
			String probe = p.asString();
			require(!probe.isBlank(), slug, "blank probe");
			probes.add(probe);
		}
		require(!probes.isEmpty() && probes.size() <= 10, slug, "1 to 10 probes");

		List<AwsLab.Check> checks = new ArrayList<>();
		for (JsonNode c : root.path("checks")) {
			String id = c.path("id").asString();
			require(ID.matcher(id).matches(), slug, "bad check id " + id);
			int probe = c.path("probe").asInt(0);
			require(probe >= 1 && probe <= probes.size(), slug, "check " + id + " reads a missing probe");
			AwsLab.Op op = AwsLab.Op.valueOf(c.path("op").asString("").toUpperCase(Locale.ROOT));
			String value = c.path("value").isMissingNode() || c.path("value").isNull() ? null : c.path("value").asString();
			require(op == AwsLab.Op.EXISTS || value != null, slug, "check " + id + " needs a value");
			if (op == AwsLab.Op.MATCHES || op == AwsLab.Op.ALL_MATCH || op == AwsLab.Op.NONE_MATCH) {
				Pattern.compile(value);
			}
			if (op == AwsLab.Op.COUNT_AT_LEAST) {
				Integer.parseInt(value);
			}
			checks.add(new AwsLab.Check(id, probe, c.path("path").asString(""), op, value,
					text(c.path("title"), slug, "check title"), text(c.path("explain"), slug, "check explain")));
		}
		require(checks.size() >= 2 && checks.size() <= 8, slug, "2 to 8 checks");
		require(checks.stream().map(AwsLab.Check::id).distinct().count() == checks.size(), slug, "duplicate check");

		List<Text> hints = new ArrayList<>();
		for (JsonNode h : root.path("hints")) {
			hints.add(text(h, slug, "hint"));
		}
		require(hints.size() >= 2 && hints.size() <= 3, slug, "2 or 3 hints");
		int minutes = root.path("minutes").asInt(0);
		require(minutes > 0 && minutes <= 60, slug, "minutes");
		String level = root.path("level").asString("");
		require(Set.of("junior", "mid", "senior").contains(level), slug, "level junior|mid|senior");
		return new AwsLab(slug, root.path("order").asInt(0), mode, access, level, minutes,
				text(root.path("title"), slug, "title"), text(root.path("summary"), slug, "summary"),
				text(root.path("task"), slug, "task"), hints, text(root.path("takeaway"), slug, "takeaway"), starter,
				solution, probes, checks);
	}

	private static String slugOf(Resource json) {
		String url;
		try {
			url = json.getURL().toString();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		String[] parts = url.split("/");
		return parts[parts.length - 2];
	}

	private static String read(Resource dir, String name, String slug) throws IOException {
		Resource file = dir.createRelative(name);
		require(file.exists(), slug, "missing " + name);
		try (InputStream in = file.getInputStream()) {
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}

	private static Text text(JsonNode node, String slug, String what) {
		Text text = new Text(node.path("vi").asString(null), node.path("en").asString(null));
		require(text.complete(), slug, what + " needs vi and en");
		return text;
	}

	private static void require(boolean ok, String slug, String problem) {
		if (!ok) {
			throw new IllegalStateException("AWS lab " + slug + ": " + problem);
		}
	}

}
