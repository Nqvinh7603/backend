package com.vinhnq.api.shared.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.coderun.application.CodeRunService;
import com.vinhnq.api.coderun.domain.RunMode;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.tracing.Span;
import io.micrometer.tracing.Tracer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/**
 * Given OpenTelemetry tracing, When code runs inside a span, Then its log lines carry the trace and span ids; key
 * service methods annotated with {@code @Observed} produce a timer; HTTP requests are observed too.
 */
@ExtendWith(OutputCaptureExtension.class)
class ObservabilityTest extends IntegrationTestSupport {

	@Autowired
	Tracer tracer;

	@Autowired
	MeterRegistry meters;

	@Autowired
	CodeRunService runs;

	@Test
	void givenASpan_whenLogging_thenTheLineCarriesItsTraceAndSpanIds(CapturedOutput output) {
		Span span = tracer.nextSpan().name("test-span").start();
		try (Tracer.SpanInScope ignored = tracer.withSpan(span)) {
			LoggerFactory.getLogger(ObservabilityTest.class).info("correlated line");
		}
		finally {
			span.end();
		}
		assertThat(span.context().traceId()).hasSize(32);
		String line = output.getOut().lines().filter(l -> l.contains("correlated line")).findFirst().orElseThrow();
		assertThat(line).contains(span.context().traceId()).contains(span.context().spanId());
	}

	@Test
	void givenObservedServiceMethod_whenCalled_thenItIsTimed_evenWhenItThrows() {
		long before = timerCount("code.run.submit");
		try {
			runs.submit(existingUser().id(), "no-such-exercise", RunMode.RUN, "class Main {}");
		}
		catch (RuntimeException expected) {
			// unknown exercise: still observed, tagged with the error
		}
		assertThat(timerCount("code.run.submit")).isEqualTo(before + 1);
	}

	@Test
	void givenAnHttpRequest_thenTheServerObservationIsRecorded() throws Exception {
		mvc.perform(get("/api/actuator/health")).andExpect(status().isOk());
		assertThat(meters.find("http.server.requests").timers()).isNotEmpty();
	}

	private long timerCount(String name) {
		return meters.find(name).timers().stream().mapToLong(t -> t.count()).sum();
	}

}
