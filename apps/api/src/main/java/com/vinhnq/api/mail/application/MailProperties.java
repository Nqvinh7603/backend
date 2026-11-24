package com.vinhnq.api.mail.application;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param from sender address (MAIL_USERNAME)
 * @param fromName display name
 * @param pollInterval how often the outbox is polled
 */
@ConfigurationProperties("app.mail")
public record MailProperties(String from, String fromName, Duration pollInterval) {

	public MailProperties {
		fromName = fromName == null ? "Sổ ôn Backend" : fromName;
		pollInterval = pollInterval == null ? Duration.ofSeconds(5) : pollInterval;
	}

}
