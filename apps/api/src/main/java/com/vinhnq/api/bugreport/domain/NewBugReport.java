package com.vinhnq.api.bugreport.domain;

import java.util.List;

/**
 * A report as the service stores it, already cleaned ({@link ReportText}): blank optional fields are null.
 * {@code userId} is the signed-in member (from the session, never from the body), null for a guest.
 */
public record NewBugReport(BugReportKind kind, String message, String expected, String steps, String email, Long userId,
		String pageUrl, String locale, String viewport, String userAgent, String appVersion, List<String> consoleErrors,
		Screenshot screenshot) {

	public NewBugReport {
		consoleErrors = consoleErrors == null ? List.of() : List.copyOf(consoleErrors);
	}

}
