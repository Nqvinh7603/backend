package com.vinhnq.api.credentials.application;

import com.vinhnq.api.credentials.domain.LoginLimits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Password login throttling (app.login.*); defaults per 15 minutes: 5 failures per (email, IP), 20 per IP, 50 per
 * email across all IPs; 3 mails per recipient per window.
 */
@Validated
@ConfigurationProperties("app.login")
public record LoginProperties(@Min(1) int maxFailuresPerEmailAndIp, @Min(1) int maxFailuresPerIp,
		@Min(1) int maxFailuresPerEmail, @NotNull Duration window, @Min(1) int maxMailsPerWindow) {

	public LoginProperties {
		maxFailuresPerEmailAndIp = maxFailuresPerEmailAndIp == 0 ? 5 : maxFailuresPerEmailAndIp;
		maxFailuresPerIp = maxFailuresPerIp == 0 ? 20 : maxFailuresPerIp;
		maxFailuresPerEmail = maxFailuresPerEmail == 0 ? 50 : maxFailuresPerEmail;
		window = window == null ? Duration.ofMinutes(15) : window;
		maxMailsPerWindow = maxMailsPerWindow == 0 ? 3 : maxMailsPerWindow;
	}

	LoginLimits limits() {
		return new LoginLimits(maxFailuresPerEmailAndIp, maxFailuresPerIp, maxFailuresPerEmail, window,
				maxMailsPerWindow);
	}

}
