package com.vinhnq.api.readcount.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Question reads of signed-in members ({@code app.question-read.*}).
 *
 * @param dailyCap most distinct questions one member adds per Vietnam day (default 300)
 * @param retention how long rows are kept (default 90 days, like question_view)
 */
@ConfigurationProperties("app.question-read")
public record QuestionReadProperties(Integer dailyCap, Duration retention) {

	public QuestionReadProperties {
		dailyCap = dailyCap == null ? 300 : Math.max(1, dailyCap);
		retention = retention == null ? Duration.ofDays(90) : retention;
	}

}
