package com.vinhnq.api.aiinterview.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.anthropic.models.beta.messages.MessageCreateParams;
import com.vinhnq.api.aiinterview.domain.GradingPrompt;
import java.math.BigDecimal;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/** The request the SDK would send (built only: no client, no network). */
class ClaudeGradingModelTest {

	private static AiProperties props(String key) {
		return new AiProperties(key, "claude-opus-5-5", "medium", "low", 16_000, Duration.ofSeconds(120),
				new BigDecimal("95"), new BigDecimal("8"),
				new AiProperties.Price(new BigDecimal("4"), new BigDecimal("20"), new BigDecimal("5"),
						new BigDecimal("0.2")),
				new AiProperties.AnswersPerDay(2, 10, 30), new AiProperties.Questions(2, 5), 5, 1500);
	}

	@Test
	void givenAGradingRequest_whenParamsBuilt_thenOpus55EffortSchemaCachedSystemAndDefaultFallbacks() {
		ClaudeGradingModel model = new ClaudeGradingModel(props(null));

		MessageCreateParams params = model.params(new GradingPrompt.Request(GradingPrompt.Mode.ANSWER, "vi", "mid",
				"Q?", null, "ref", "answer"), "medium");
		String body = params._body().toString();

		assertThat(params.model().asString()).isEqualTo("claude-opus-5-5");
		assertThat(params.maxTokens()).isEqualTo(16_000L);
		assertThat(params.betas().orElseThrow()).anySatisfy(b -> assertThat(b.asString())
			.isEqualTo(ClaudeGradingModel.FALLBACK_BETA));
		assertThat(params.fallbacks()).isPresent();
		assertThat(body).contains("medium", "better_answer", "additionalProperties", "cacheControl");
		assertThat(params.thinking()).isEmpty();
	}

	@Test
	void givenNoKey_whenAsked_thenNotConfiguredAndNoCall() {
		ClaudeGradingModel model = new ClaudeGradingModel(props(""));

		assertThat(model.configured()).isFalse();
		assertThat(model.grade(new GradingPrompt.Request(GradingPrompt.Mode.ANSWER, "vi", null, "Q", null, "r", "a"),
				"low")
			.outcome()).hasToString("FAILED");
		assertThat(props("sk-secret").toString()).doesNotContain("sk-secret");
	}

}
