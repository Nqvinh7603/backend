package com.vinhnq.api.shared.config;

import jakarta.validation.constraints.NotBlank;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Public origin of the site (frontend and /api share it), cookie policy, and the bootstrap owner emails
 * (OWNER_EMAILS, comma separated).
 */
@Validated
@ConfigurationProperties("app")
public record AppProperties(@NotBlank String baseUrl, boolean cookieSecure, List<String> ownerEmails) {

	public AppProperties {
		baseUrl = baseUrl == null ? null : baseUrl.replaceAll("/+$", "");
		ownerEmails = ownerEmails == null ? List.of() : List.copyOf(ownerEmails);
	}

}
