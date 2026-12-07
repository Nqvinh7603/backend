package com.vinhnq.api.mail.application;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param from sender address (MAIL_USERNAME); blank keeps mails queued and retrying
 * @param fromName display name
 * @param pollInterval how often the outbox is polled (MAIL_POLL_INTERVAL)
 * @param batchSize rows claimed per transaction
 * @param maxAttempts delivery attempts before a row is marked FAILED
 * @param bulkDailyCap most bulk (newsletter) mails sent in any rolling 24 hours (MAIL_BULK_DAILY_CAP, default 400);
 * Gmail allows about 500 a day in total, the rest is left for transactional mail. Bulk rows over the cap wait, they
 * never fail.
 * @param providerDailyLimit mails the provider accepts per day across all mail (Resend free: 100); shown on the admin
 * Email screen, not enforced here
 * @param providerMonthlyLimit the same per month (Resend free: 3,000)
 */
@Validated
@ConfigurationProperties("app.mail")
public record MailProperties(String from, @NotBlank String fromName, String replyTo, @NotNull Duration pollInterval,
		@Min(1) @Max(100) int batchSize, @Min(1) @Max(20) int maxAttempts, @Min(0) Integer bulkDailyCap,
		@Min(1) Integer providerDailyLimit, @Min(1) Integer providerMonthlyLimit) {

	public static final int DEFAULT_BULK_DAILY_CAP = 400;

	public static final int DEFAULT_PROVIDER_DAILY_LIMIT = 100;

	public static final int DEFAULT_PROVIDER_MONTHLY_LIMIT = 3000;

	public MailProperties {
		fromName = fromName == null ? "SteelReed" : fromName;
		pollInterval = pollInterval == null ? Duration.ofSeconds(5) : pollInterval;
		batchSize = batchSize == 0 ? 10 : batchSize;
		maxAttempts = maxAttempts == 0 ? 8 : maxAttempts;
		bulkDailyCap = bulkDailyCap == null ? DEFAULT_BULK_DAILY_CAP : bulkDailyCap;
		providerDailyLimit = providerDailyLimit == null ? DEFAULT_PROVIDER_DAILY_LIMIT : providerDailyLimit;
		providerMonthlyLimit = providerMonthlyLimit == null ? DEFAULT_PROVIDER_MONTHLY_LIMIT : providerMonthlyLimit;
	}

}
