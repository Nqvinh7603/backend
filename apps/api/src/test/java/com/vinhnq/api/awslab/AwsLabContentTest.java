package com.vinhnq.api.awslab;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.awslab.application.AwsGrader;
import com.vinhnq.api.awslab.application.AwsLabCatalog;
import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.awslab.domain.AwsResult;
import com.vinhnq.api.coderun.domain.RawRun;
import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * The 10 AWS labs as shipped, and their grading on real emulator output: each lab's solution and starter were run
 * through the sandbox image (apps/aws-sandbox/test/record-fixtures.sh, aws-emulator 1.0.1216) and the raw results kept
 * in src/test/resources/aws-lab-fixtures. The solution must pass every check, the starter must fail at least one.
 */
class AwsLabContentTest {

	static final AwsLabCatalog CATALOG = new AwsLabCatalog();

	static final Path FIXTURES = Path.of("src/test/resources/aws-lab-fixtures");

	static Stream<AwsLab> labs() {
		return CATALOG.all().stream();
	}

	@Test
	void givenTheCatalog_whenLoaded_thenTenLabsInOrderLabOneFreeTheRestPro() {
		List<AwsLab> labs = CATALOG.all();
		assertThat(labs).hasSize(10);
		assertThat(labs).extracting(AwsLab::order).containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
		assertThat(labs.getFirst().slug()).isEqualTo("s3-versioning");
		assertThat(labs.getFirst().access()).isEqualTo(AwsLab.Access.FREE);
		assertThat(labs.subList(1, labs.size())).allMatch(l -> l.access() == AwsLab.Access.PRO);
		assertThat(labs).filteredOn(l -> l.mode() == AwsLab.Mode.TERRAFORM).hasSize(2);
	}

	@ParameterizedTest
	@MethodSource("labs")
	void givenALab_whenItsTextsAreRead_thenShortAndInBothLanguages(AwsLab lab) {
		assertThat(lab.title().vi().length()).isLessThanOrEqualTo(70);
		assertThat(lab.title().en().length()).isLessThanOrEqualTo(80);
		assertThat(lab.summary().vi()).doesNotContain("!");
		assertThat(lab.starter()).isNotBlank().isNotEqualTo(lab.solution());
		// The probes are the grading key: never echoed into what the member sees.
		for (String probe : lab.probes()) {
			assertThat(lab.task().vi() + lab.task().en() + lab.starter()).doesNotContain(probe);
		}
	}

	@ParameterizedTest
	@MethodSource("labs")
	void givenTheRecordedSolutionRun_whenGraded_thenEveryCheckPasses(AwsLab lab) throws IOException {
		AwsResult result = AwsGrader.grade(lab.checks(), fixture(lab, "solution"));
		assertThat(result.checks()).as(lab.slug() + " solution: " + result.checks()).allMatch(AwsResult.CheckOutcome::passed);
		assertThat(result.scriptExit()).as(lab.slug() + " solution script exit").isZero();
	}

	@ParameterizedTest
	@MethodSource("labs")
	void givenTheRecordedStarterRun_whenGraded_thenItDoesNotPass(AwsLab lab) throws IOException {
		AwsResult result = AwsGrader.grade(lab.checks(), fixture(lab, "starter"));
		assertThat(result.passed()).as(lab.slug() + " starter must not pass").isFalse();
	}

	/**
	 * Hand-edited from the recorded solution: web-sg also lets in UDP 443 and all protocols ({@code -1}). Every other
	 * check still passes, so only the protocol/port check stands between this answer and a pass.
	 */
	@Test
	void givenWebSgWithExtraUdpAndAllProtocolRules_whenGraded_thenOnlyTheSecurityGroupCheckFails() throws IOException {
		AwsLab lab = CATALOG.all().stream().filter(l -> l.slug().equals("vpc-public-private")).findFirst().orElseThrow();
		AwsResult result = AwsGrader.grade(lab.checks(), fixture(lab, "open-sg"));
		assertThat(result.passed()).isFalse();
		assertThat(result.checks()).filteredOn(c -> !c.passed()).extracting(AwsResult.CheckOutcome::id).containsExactly("sg-443");
	}

	/** result.properties + script.out + pN.out, read the way the runner builds the raw result. */
	static RawRun fixture(AwsLab lab, String variant) throws IOException {
		Path dir = FIXTURES.resolve(lab.slug()).resolve(variant);
		Properties props = new Properties();
		props.load(new StringReader(Files.readString(dir.resolve("result.properties"), StandardCharsets.UTF_8)));
		List<RawRun.Test> tests = new ArrayList<>();
		tests.add(new RawRun.Test(Integer.parseInt(props.getProperty("script.exit")),
				Long.parseLong(props.getProperty("script.timeMs")), 0, Boolean.parseBoolean(props.getProperty("script.timedOut")),
				false, Files.readString(dir.resolve("script.out")), ""));
		int probes = Integer.parseInt(props.getProperty("probes"));
		assertThat(probes).as(lab.slug() + " " + variant + " probes recorded").isEqualTo(lab.probes().size());
		for (int i = 1; i <= probes; i++) {
			Path out = dir.resolve("p" + i + ".out");
			tests.add(new RawRun.Test(Integer.parseInt(props.getProperty("p" + i + ".exit")), 0, 0, false, false,
					Files.exists(out) ? Files.readString(out) : "", ""));
		}
		return new RawRun(new RawRun.Compile(true, Long.parseLong(props.getProperty("bootMs")), false, ""), tests);
	}

}
