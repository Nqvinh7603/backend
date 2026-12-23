package com.vinhnq.api.shared.config;

import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.unit.DataSize;
import org.springframework.validation.annotation.Validated;

/**
 * Request body limits checked (Content-Length, or counted for chunked bodies) before anything is parsed.
 * @param maxBody default limit for every request body (MAX_REQUEST_BODY)
 * @param largeBodyPaths paths with their own, larger, feature-specific limit (e.g. /api/progress)
 */
@Validated
@ConfigurationProperties("app.limits")
public record LimitsProperties(@NotNull DataSize maxBody, List<String> largeBodyPaths) {

	public LimitsProperties {
		maxBody = maxBody == null ? DataSize.ofKilobytes(64) : maxBody;
		largeBodyPaths = largeBodyPaths == null ? List.of("/api/progress", "/api/internal/content/catalog", "/api/me/boards/import", "/api/bug-reports",
				"/api/admin/courses/chapters", "/api/admin/courses/files") : List.copyOf(largeBodyPaths);
	}

}
