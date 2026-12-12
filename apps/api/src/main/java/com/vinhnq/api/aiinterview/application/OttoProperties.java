package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiTier;
import com.vinhnq.api.aiinterview.domain.TokenUsage;
import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * {@code app.ai.otto.*}: "Hỏi Otto" (Claude Haiku 5.5). The API key, the kill switch and the daily / monthly budgets are
 * grading's ({@link AiProperties}); {@code dailyBudgetUsd} is chat's own share of the day, so chat never starves grading.
 */
@ConfigurationProperties("app.ai.otto")
public record OttoProperties(String model, String effort, long maxTokens, Duration timeout, BigDecimal dailyBudgetUsd,
		AiProperties.Price price, AiProperties.AnswersPerDay messagesPerDay, int minSecondsBetweenCalls,
		int maxQuestionChars, int historyTurns, int sources, int excerptChars, int retentionDays) {

	public TokenUsage.Prices prices() {
		return new TokenUsage.Prices(price.input(), price.output(), price.cacheWrite(), price.cacheRead());
	}

	/** Chat messages per Vietnam day (refusals, failures and "no source" replies do not count). */
	public int messagesPerDay(AiTier tier) {
		return switch (tier) {
			case FREE -> messagesPerDay.free();
			case PRO -> messagesPerDay.pro();
			case MAX -> messagesPerDay.max();
		};
	}

}
