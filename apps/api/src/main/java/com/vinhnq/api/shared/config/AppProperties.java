package com.vinhnq.api.shared.config;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * @param baseUrl public origin of the site; frontend and /api share it (APP_BASE_URL)
 * @param cookieSecure Secure flag on cookies (COOKIE_SECURE)
 * @param ownerEmails bootstrap owners (OWNER_EMAILS, comma separated)
 */
@Validated
@ConfigurationProperties("app")
public record AppProperties(@NotBlank @Pattern(regexp = "https?://[^/]+(/.*)?") String baseUrl,
		boolean cookieSecure, List<String> ownerEmails) {

	public AppProperties {
		baseUrl = baseUrl == null ? null : baseUrl.replaceAll("/+$", "");
		ownerEmails = ownerEmails == null ? List.of() : List.copyOf(ownerEmails);
	}

}
