package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiTier;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** {@code app.ai.*} (application.yml). The key is only ever read from ANTHROPIC_API_KEY and never logged. */
@ConfigurationProperties("app.ai")
public record AiProperties(String apiKey, String model, String effort, String followUpEffort, long maxTokens,
		Duration timeout, BigDecimal monthlyBudgetUsd, BigDecimal dailyBudgetUsd, Price price, AnswersPerDay answersPerDay,
		Questions questions,
		int minSecondsBetweenCalls, int maxAnswerChars) {

	public record Price(BigDecimal input, BigDecimal output, BigDecimal cacheWrite, BigDecimal cacheRead) {
	}

	public record AnswersPerDay(int free, int pro, int max) {
	}

	public record Questions(int free, int paid) {
	}

	public boolean hasKey() {
		return apiKey != null && !apiKey.isBlank();
	}

	public TokenUsage.Prices prices() {
		return new TokenUsage.Prices(price.input(), price.output(), price.cacheWrite(), price.cacheRead());
	}

	/** Graded answers per Vietnam day (follow-up answers count too). */
	public int answersPerDay(AiTier tier) {
		return switch (tier) {
			case FREE -> answersPerDay.free();
			case PRO -> answersPerDay.pro();
			case MAX -> answersPerDay.max();
		};
	}

	public int questions(AiTier tier) {
		return tier == AiTier.FREE ? questions.free() : questions.paid();
	}

	/** Never print the key (records print every component by default). */
	@Override
	public String toString() {
		return "AiProperties[model=" + model + ", effort=" + effort + ", key=" + (hasKey() ? "set" : "unset") + "]";
	}

}
