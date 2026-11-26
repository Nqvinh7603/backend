package com.vinhnq.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class RawResultTest {

	@Test
	void json_survives_hostile_output() throws Exception {
		String nasty = "quote\" back\\slash \n\t\r ctrl\u0001 lone\uD800surrogate pair😀 sep ";
		RawResult result = new RawResult("boot", new RawResult.Compile(true, 12, false, nasty),
				List.of(new RawResult.Test(0, 5, 1024, false, false, nasty, "")));
		var tree = new ObjectMapper().readTree(result.toJson());
		assertThat(tree.at("/compile/output").asString()).startsWith("quote\" back\\slash \n\t\r ctrl\u0001 lone�surrogate pair😀");
		assertThat(tree.at("/tests/0/memoryKb").asLong()).isEqualTo(1024);
	}

}
