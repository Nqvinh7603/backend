package com.vinhnq.api.incidentlab;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.incidentlab.application.IncidentLabCatalog;
import com.vinhnq.api.incidentlab.domain.IncidentLab;
import com.vinhnq.api.incidentlab.domain.SourceAssembler;
import com.vinhnq.api.incidentlab.domain.VerifyGrader;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * Every shipped incident lab, run for real the way the sandbox runs it ({@link LabCheck}: same assembly, JVM flags,
 * one JVM per check, same grading): the starter compiles, passes its functional check and fails verify; the reference
 * fix passes every check; every known fake fix (src/test/resources/incident-lab-fakes/&lt;slug&gt;/&lt;name&gt;) fails.
 * Plus the content rules the catalog cannot see (conventions the assembler relies on, sizes, postmortem shape).
 */
class IncidentLabContentTest {

	static final Path LABS = Paths.get("src/main/resources/incident-labs");

	static final Path FAKES = Paths.get("src/test/resources/incident-lab-fakes");

	static final IncidentLabCatalog CATALOG = new IncidentLabCatalog();

	static final Pattern TOP_LEVEL_TYPE = Pattern.compile(
			"^(?:public\\s+)?(?:(?:final|abstract|sealed|non-sealed)\\s+)*(?:class|interface|record|enum)\\s+(\\w+)",
			Pattern.MULTILINE);

	static Stream<IncidentLab> labs() {
		return CATALOG.all().stream();
	}

	static LabCheck.Spec spec(IncidentLab lab) {
		return new LabCheck.Spec(LABS.resolve(lab.slug()),
				lab.files().stream().map(f -> new LabCheck.LabFile(f.path(), f.editable())).toList(),
				lab.checks().stream().map(IncidentLab.Check::id).toList(), lab.memoryMb(), lab.timeLimitMs());
	}

	@Test
	void shipsFiveLabsFromJuniorToSenior() {
		assertThat(CATALOG.all()).extracting(IncidentLab::slug)
			.containsExactly("order-list-n-plus-one", "price-cache-oom", "checkout-pool-exhaustion", "transfer-deadlock",
					"duplicate-charge-retry");
		assertThat(CATALOG.all()).extracting(IncidentLab::level)
			.isSortedAccordingTo((a, b) -> a.compareTo(b));
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("labs")
	void starterCompilesWorksFunctionallyButFailsVerify(IncidentLab lab) throws Exception {
		VerifyGrader.Result result = LabCheck.run(spec(lab), Map.of());

		assertThat(result.compiled()).as(result.compileOutput()).isTrue();
		assertThat(result.checks().getFirst().passed()).as("first check of the starter: " + result.checks().getFirst())
			.isTrue();
		assertThat(result.fixed()).as("the starter must fail verify: " + result.checks()).isFalse();
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("labs")
	void referenceFixPassesEveryCheck(IncidentLab lab) throws Exception {
		VerifyGrader.Result result = LabCheck.run(spec(lab), lab.solution());

		assertThat(result.compiled()).as(result.compileOutput()).isTrue();
		assertThat(result.checks()).as("solution").allMatch(VerifyGrader.CheckOutcome::passed);
		assertThat(result.fixed()).isTrue();
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("labs")
	void plausibleFakeFixesFailVerify(IncidentLab lab) throws Exception {
		Path dir = FAKES.resolve(lab.slug());
		assertThat(dir).as("at least two fake fixes for " + lab.slug()).isDirectory();
		List<Path> fakes;
		try (Stream<Path> list = Files.list(dir)) {
			fakes = list.filter(Files::isDirectory).sorted().toList();
		}
		assertThat(fakes).hasSizeGreaterThanOrEqualTo(2);
		for (Path fake : fakes) {
			VerifyGrader.Result result = LabCheck.run(spec(lab), LabCheck.overrides(spec(lab), fake));
			assertThat(result.compiled()).as(fake + ": " + result.compileOutput()).isTrue();
			assertThat(result.fixed()).as(fake + " must fail verify: " + result.checks()).isFalse();
		}
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("labs")
	void sourcesFollowTheConventionsTheAssemblerReliesOn(IncidentLab lab) throws IOException {
		Path code = LABS.resolve(lab.slug()).resolve("code");
		Set<String> listed = new HashSet<>(lab.files().stream().map(IncidentLab.LabFile::path).toList());
		try (Stream<Path> walk = Files.walk(code)) {
			List<String> onDisk = walk.filter(Files::isRegularFile).map(p -> code.relativize(p).toString()).toList();
			assertThat(onDisk).as("every file under code/ is listed in lab.json").allMatch(listed::contains);
		}
		Set<String> types = new HashSet<>();
		List<SourceAssembler.Unit> units = new ArrayList<>();
		for (IncidentLab.LabFile file : lab.files()) {
			Matcher m = TOP_LEVEL_TYPE.matcher(file.content());
			while (m.find()) {
				assertThat(types.add(m.group(1))).as("simple class name %s is unique in %s", m.group(1), lab.slug()).isTrue();
			}
			assertThat(file.content()).as(file.path() + ": no static import of the lab's own classes")
				.doesNotContainPattern("(?m)^import static com\\.");
			units.add(new SourceAssembler.Unit(file.path(), file.content(), false, false));
		}
		units.add(new SourceAssembler.Unit("harness/Main.java", lab.harness(), true, true));
		String assembled = SourceAssembler.assemble(units).source();
		// Room for the member's edits under the code_job limit.
		assertThat(assembled.getBytes(StandardCharsets.UTF_8).length).isLessThan(CodeRunService.MAX_EXTERNAL_SOURCE * 3 / 4);
		assertThat(lab.harness()).contains("@@CHECK ", "Runtime.getRuntime().halt(0)");
	}

	@ParameterizedTest(name = "{0}")
	@MethodSource("labs")
	void telemetryAndPostmortemHaveTheExpectedShape(IncidentLab lab) {
		assertThat(lab.logsJson().getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(300 * 1024);
		assertThat(lab.metricsJson().getBytes(StandardCharsets.UTF_8).length).isLessThanOrEqualTo(30 * 1024);
		for (String postmortem : List.of(lab.postmortem().vi(), lab.postmortem().en())) {
			assertThat(postmortem.lines().filter(l -> l.startsWith("## "))).hasSize(7);
			assertThat(postmortem).contains("| --- |", "```java");
		}
		assertThat(lab.related()).allMatch(r -> r.ref().matches("[a-z0-9-]+/[a-z0-9-]+"));
	}

}
