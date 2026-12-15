package com.vinhnq.api.awslab;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.awslab.application.AwsGrader;
import com.vinhnq.api.awslab.domain.AwsLab;
import com.vinhnq.api.awslab.domain.AwsResult;
import com.vinhnq.api.awslab.domain.Text;
import com.vinhnq.api.coderun.domain.RawRun;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The declarative grader on hand-written probe output: one behaviour per test, Given / When / Then. */
class AwsGraderTest {

	static final Text T = new Text("t", "t");

	static AwsLab.Check check(int probe, String path, AwsLab.Op op, String value) {
		return new AwsLab.Check("c", probe, path, op, value, T, T);
	}

	/** tests[0] = script, tests[i] = probe i. */
	static RawRun run(int scriptExit, Object... probes) {
		List<RawRun.Test> tests = new ArrayList<>();
		tests.add(new RawRun.Test(scriptExit, 1200, 0, false, false, "script output", ""));
		for (int i = 0; i < probes.length; i += 2) {
			tests.add(new RawRun.Test((Integer) probes[i], 900, 0, false, false, (String) probes[i + 1], ""));
		}
		return new RawRun(new RawRun.Compile(true, 800, false, ""), tests);
	}

	static boolean passes(AwsLab.Check check, RawRun raw) {
		return AwsGrader.grade(List.of(check), raw).passed();
	}

	@Test
	void givenVersioningEnabled_whenEqualsEnabled_thenPasses() {
		assertThat(passes(check(1, "Status", AwsLab.Op.EQUALS, "Enabled"), run(0, 0, "{\"Status\":\"Enabled\"}"))).isTrue();
	}

	@Test
	void givenVersioningSuspended_whenEqualsEnabled_thenFailsAndReportsWhatItFound() {
		AwsResult result = AwsGrader.grade(List.of(check(1, "Status", AwsLab.Op.EQUALS, "Enabled")),
				run(0, 0, "{\"Status\":\"Suspended\"}"));
		assertThat(result.passed()).isFalse();
		assertThat(result.checks().getFirst().found()).isEqualTo("Suspended");
	}

	@Test
	void givenBucketNeverVersioned_whenTheFieldIsMissing_thenEqualsFails() {
		assertThat(passes(check(1, "Status", AwsLab.Op.EQUALS, "Enabled"), run(0, 0, "{}"))).isFalse();
	}

	@Test
	void givenProbeFailed_whenTheResourceDoesNotExist_thenEveryCheckOnItFails() {
		RawRun raw = run(0, 254, "");
		assertThat(passes(check(1, "", AwsLab.Op.EXISTS, null), raw)).isFalse();
		assertThat(passes(check(1, "GatewayId", AwsLab.Op.NONE_MATCH, "^igw-"), raw)).isFalse();
	}

	@Test
	void givenAllFourFlagsTrue_whenSpreadingAnObject_thenEqualsTruePasses() {
		String block = "{\"PublicAccessBlockConfiguration\":{\"BlockPublicAcls\":true,\"IgnorePublicAcls\":true,"
				+ "\"BlockPublicPolicy\":true,\"RestrictPublicBuckets\":%s}}";
		AwsLab.Check all = check(1, "PublicAccessBlockConfiguration.*", AwsLab.Op.EQUALS, "true");
		assertThat(passes(all, run(0, 0, block.formatted("true")))).isTrue();
		assertThat(passes(all, run(0, 0, block.formatted("false")))).isFalse();
	}

	@Test
	void givenAListOfNames_whenContains_thenFindsTheBucket() {
		AwsLab.Check bucket = check(1, "", AwsLab.Op.CONTAINS, "sr-lab-assets");
		assertThat(passes(bucket, run(0, 0, "[\"other\",\"sr-lab-assets\"]"))).isTrue();
		assertThat(passes(bucket, run(0, 0, "[\"other\"]"))).isFalse();
		assertThat(passes(bucket, run(0, 0, "[]"))).isFalse();
	}

	@Test
	void givenNestedArrays_whenPathSpreadsThem_thenNumbersCompareAsText() {
		String lifecycle = "{\"Rules\":[{\"Status\":\"Enabled\",\"Transitions\":[{\"Days\":30,\"StorageClass\":\"GLACIER\"}]}]}";
		assertThat(passes(check(1, "Rules.*.Transitions.*.Days", AwsLab.Op.CONTAINS, "30"), run(0, 0, lifecycle))).isTrue();
		assertThat(passes(check(1, "Rules.*.Transitions.*.Days", AwsLab.Op.CONTAINS, "90"), run(0, 0, lifecycle))).isFalse();
	}

	@Test
	void givenIamActionAsStringOrList_whenAllMatchReadOnly_thenBothShapesWork() {
		AwsLab.Check read = check(1, "Statement.Action", AwsLab.Op.ALL_MATCH, "^s3:(Get|List)[A-Za-z*]*$");
		assertThat(passes(read, run(0, 0, "{\"Statement\":{\"Effect\":\"Allow\",\"Action\":\"s3:GetObject\"}}"))).isTrue();
		assertThat(passes(read, run(0, 0,
				"{\"Statement\":[{\"Action\":[\"s3:GetObject\",\"s3:List*\"]},{\"Action\":\"s3:ListBucket\"}]}"))).isTrue();
		assertThat(passes(read, run(0, 0, "{\"Statement\":[{\"Action\":[\"s3:GetObject\",\"s3:PutObject\"]}]}"))).isFalse();
		assertThat(passes(read, run(0, 0, "{\"Statement\":[{\"Action\":\"s3:*\"}]}"))).isFalse();
	}

	@Test
	void givenWildcardResource_whenNoneMatch_thenFails() {
		AwsLab.Check noWildcard = check(1, "Statement.Resource", AwsLab.Op.NONE_MATCH, "^\\*$|^arn:aws:s3:::\\*");
		assertThat(passes(noWildcard, run(0, 0, "{\"Statement\":[{\"Resource\":\"arn:aws:s3:::sr-reports/*\"}]}"))).isTrue();
		assertThat(passes(noWildcard, run(0, 0, "{\"Statement\":[{\"Resource\":\"*\"}]}"))).isFalse();
	}

	@Test
	void givenRedrivePolicyAsJsonString_whenPathParsesIt_thenReadsTheTarget() {
		String attributes = "{\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"arn:aws:sqs:us-east-1:000000000000:orders-dlq\\\",\\\"maxReceiveCount\\\":3}\"}";
		assertThat(passes(check(1, "RedrivePolicy.@json.deadLetterTargetArn", AwsLab.Op.MATCHES, ":orders-dlq$"),
				run(0, 0, attributes))).isTrue();
		assertThat(passes(check(1, "RedrivePolicy.@json.maxReceiveCount", AwsLab.Op.EQUALS, "3"), run(0, 0, attributes)))
			.isTrue();
	}

	@Test
	void givenSecurityGroupWithAnExtraPort_whenEveryRuleMustBe443_thenFails() {
		String rules = "[{\"FromPort\":443,\"ToPort\":443},{\"FromPort\":22,\"ToPort\":22}]";
		assertThat(passes(check(1, "FromPort", AwsLab.Op.EQUALS, "443"), run(0, 0, rules))).isFalse();
		assertThat(passes(check(1, "FromPort", AwsLab.Op.EQUALS, "443"), run(0, 0, "[{\"FromPort\":443}]"))).isTrue();
	}

	@Test
	void givenWholeRulesAsJson_whenEveryRuleMustBeTcp443_thenOtherProtocolsAndRangesFail() {
		AwsLab.Check tcp443 = check(1, "", AwsLab.Op.ALL_MATCH,
				"^(?=.*\"IpProtocol\":\"tcp\")(?=.*\"FromPort\":443[,}])(?=.*\"ToPort\":443[,}])");
		String ok = "{\"IpProtocol\":\"tcp\",\"FromPort\":443,\"ToPort\":443,\"IpRanges\":[{\"CidrIp\":\"0.0.0.0/0\"}]}";
		assertThat(passes(tcp443, run(0, 0, "[" + ok + "]"))).isTrue();
		assertThat(passes(tcp443, run(0, 0, "[" + ok + ",{\"IpProtocol\":\"udp\",\"FromPort\":443,\"ToPort\":443}]"))).isFalse();
		assertThat(passes(tcp443, run(0, 0, "[" + ok + ",{\"IpProtocol\":\"-1\",\"IpRanges\":[]}]"))).isFalse();
		assertThat(passes(tcp443, run(0, 0, "[{\"IpProtocol\":\"tcp\",\"FromPort\":443,\"ToPort\":4430}]"))).isFalse();
		assertThat(passes(tcp443, run(0, 0, "[]"))).isFalse();
	}

	@Test
	void givenNoRouteTable_whenPrivateSubnetMustNotRouteToIgw_thenAnEmptyAnswerPasses() {
		assertThat(passes(check(1, "GatewayId", AwsLab.Op.NONE_MATCH, "^igw-"), run(0, 0, "[]"))).isTrue();
		assertThat(passes(check(1, "GatewayId", AwsLab.Op.NONE_MATCH, "^igw-"),
				run(0, 0, "[{\"GatewayId\":\"local\"},{\"GatewayId\":\"igw-1\"}]"))).isFalse();
	}

	@Test
	void givenTextOutput_whenTheProbeUsedOutputText_thenItIsReadAsOneString() {
		assertThat(passes(check(1, "", AwsLab.Op.EQUALS, "report-bot"), run(0, 0, "report-bot\n"))).isTrue();
	}

	@Test
	void givenCountAtLeast_whenFewerValues_thenFails() {
		assertThat(passes(check(1, "", AwsLab.Op.COUNT_AT_LEAST, "2"), run(0, 0, "[\"a\",\"b\"]"))).isTrue();
		assertThat(passes(check(1, "", AwsLab.Op.COUNT_AT_LEAST, "2"), run(0, 0, "[\"a\"]"))).isFalse();
	}

	@Test
	void givenAProbeMissingFromTheResult_whenTheSandboxStoppedEarly_thenItsChecksFail() {
		assertThat(passes(check(2, "Status", AwsLab.Op.EXISTS, null), run(0, 0, "{\"Status\":\"x\"}"))).isFalse();
	}

	@Test
	void givenAScriptThatTimedOut_whenGraded_thenTheResultSaysSoAndKeepsTheOutput() {
		RawRun raw = new RawRun(new RawRun.Compile(true, 700, false, ""),
				List.of(new RawRun.Test(124, 120000, 0, true, false, "partial", ""),
						new RawRun.Test(0, 900, 0, false, false, "{\"Status\":\"Enabled\"}", "")));
		AwsResult result = AwsGrader.grade(List.of(check(1, "Status", AwsLab.Op.EQUALS, "Enabled")), raw);
		assertThat(result.timedOut()).isTrue();
		assertThat(result.scriptExit()).isEqualTo(124);
		assertThat(result.output()).isEqualTo("partial");
		assertThat(result.bootMs()).isEqualTo(700);
		assertThat(result.passed()).isTrue();
	}

	@Test
	void givenNoChecks_whenGraded_thenNothingPassesByDefault() {
		assertThat(AwsGrader.grade(List.of(), run(0)).passed()).isFalse();
	}

}
