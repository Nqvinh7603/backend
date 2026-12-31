package com.vinhnq.api.trace;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.trace.application.TraceBundle;
import com.vinhnq.tracer.TraceRun;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import javax.tools.ToolProvider;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * The file a trace job sends to the sandbox, used the way the sandbox uses it: compiled alone as {@code Main.java}
 * with the worker's javac flags, run with the worker's JVM flags, the learner's code on stdin.
 */
class TraceBundleTest {

	@Test
	void theBundleFitsTheSandboxAndTracesAProgram(@TempDir Path dir) throws Exception {
		String source = new TraceBundle().source();
		assertThat(source.getBytes(StandardCharsets.UTF_8).length).isLessThan(64 * 1024);

		Path file = Files.writeString(dir.resolve("Main.java"), source);
		int compiled = ToolProvider.getSystemJavaCompiler()
			.run(null, null, null, "-g:none", "-proc:none", "-d", dir.toString(), file.toString());
		assertThat(compiled).isZero();

		List<String> command = new ArrayList<>(TraceRun.sandboxJvm());
		command.add("-cp");
		command.add(dir.toString());
		command.add("Main");
		// The learner's class is also called Main: it must not collide with the bootstrap class.
		String learner = """
				public class Main {
				  public static void main(String[] args) {
				    int tong = 0;
				    for (int i = 1; i <= 3; i++) {
				      tong += i;
				    }
				    System.out.println("tổng " + tong);
				  }
				}
				""";
		JsonNode trace = JsonMapper.builder().build().readTree(TraceRun.exec(command, TraceRun.stdin(learner, "")));
		assertThat(trace.get("trace").asInt()).isEqualTo(1);
		assertThat(trace.get("status").asString()).isEqualTo("done");
		StringBuilder printed = new StringBuilder();
		trace.get("steps").forEach(step -> printed.append(step.path("o").asString("")));
		assertThat(printed.toString()).isEqualTo("tổng 6\n");
	}

}
