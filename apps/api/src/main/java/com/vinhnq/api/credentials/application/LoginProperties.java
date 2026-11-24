package com.vinhnq.api.credentials.application;

import com.vinhnq.api.credentials.domain.LoginLimits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Password login throttling (app.login.*); defaults: 5 failures per email and 20 per IP per 15 minutes, 3 mails
 * per recipient per window.
 */
@Validated
@ConfigurationProperties("app.login")
public record LoginProperties(@Min(1) int maxFailuresPerEmail, @Min(1) int maxFailuresPerIp, @NotNull Duration window,
		@Min(1) int maxMailsPerWindow) {

	public LoginProperties {
		maxFailuresPerEmail = maxFailuresPerEmail == 0 ? 5 : maxFailuresPerEmail;
		maxFailuresPerIp = maxFailuresPerIp == 0 ? 20 : maxFailuresPerIp;
		window = window == null ? Duration.ofMinutes(15) : window;
		maxMailsPerWindow = maxMailsPerWindow == 0 ? 3 : maxMailsPerWindow;
	}

	LoginLimits limits() {
		return new LoginLimits(maxFailuresPerEmail, maxFailuresPerIp, window, maxMailsPerWindow);
	}

}
