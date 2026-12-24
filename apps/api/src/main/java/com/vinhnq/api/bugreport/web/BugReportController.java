package com.vinhnq.api.bugreport.web;

import com.vinhnq.api.bugreport.application.BugReportService;
import com.vinhnq.api.bugreport.domain.BugReportKind;
import com.vinhnq.api.bugreport.domain.BugReportLimits;
import com.vinhnq.api.bugreport.domain.NewBugReport;
import com.vinhnq.api.bugreport.domain.ReportText;
import com.vinhnq.api.bugreport.domain.ScreenshotImage;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Góp ý & báo lỗi" from the floating button, the companion panel or the footer, and the request form of /mentor/.
 * Guests may send (SecurityConfig lists the path as public; CSRF still applies, like sign-up). The signed-in user comes
 * from the session, never from the body. The answer carries only the new id: nothing the sender typed is echoed back.
 */
@RestController
@Tag(name = "Bug reports", description = "Feedback and bug reports from readers")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BugReportController {

	static final String PATH = "/api/bug-reports";

	private final BugReportService reports;

	/**
	 * {@code context}: what the browser attaches (page path, locale, viewport, app version, last console errors); the
	 * server cleans it again and adds the user agent. {@code screenshot}: base64 PNG / JPEG / WebP, at most 2 MB.
	 */
	record SubmitRequest(@NotNull BugReportKind kind,
			@NotNull @Size(min = BugReportLimits.MESSAGE_MIN, max = BugReportLimits.MESSAGE_MAX) String message,
			@Size(max = BugReportLimits.EXPECTED_MAX) String expected, @Size(max = BugReportLimits.STEPS_MAX) String steps,
			@Size(max = BugReportLimits.EMAIL_MAX) String email, @Valid Context context, String screenshot) {
	}

	record Context(@Size(max = BugReportLimits.URL_MAX * 2) String url, @Size(max = 16) String locale,
			@Size(max = 16) String viewport, @Size(max = 64) String appVersion,
			@Size(max = 20) List<@Size(max = 2000) String> consoleErrors) {
	}

	record SubmitResponse(long id) {
	}

	@Operation(summary = "Send feedback, a bug report or a mentor request (guests too; MENTOR needs an email to answer to); 5 an hour per IP and per account")
	@PostMapping(PATH)
	@ResponseStatus(HttpStatus.CREATED)
	SubmitResponse submit(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody SubmitRequest body,
			HttpServletRequest request) {
		String message = ReportText.optional(body.message(), BugReportLimits.MESSAGE_MAX);
		if (message == null || message.length() < BugReportLimits.MESSAGE_MIN) {
			throw new InvalidInputException(
					"message needs at least " + BugReportLimits.MESSAGE_MIN + " characters");
		}
		String email = ReportText.email(body.email());
		if (body.kind() == BugReportKind.MENTOR && email == null) {
			throw new InvalidInputException("email is required for a mentor request");
		}
		Context context = body.context() == null ? new Context(null, null, null, null, null) : body.context();
		NewBugReport report = new NewBugReport(body.kind(), message,
				ReportText.optional(body.expected(), BugReportLimits.EXPECTED_MAX),
				ReportText.optional(body.steps(), BugReportLimits.STEPS_MAX), email,
				principal == null ? null : principal.id(), ReportText.pagePath(context.url()),
				ReportText.locale(context.locale()), ReportText.viewport(context.viewport()),
				ReportText.optional(request.getHeader(HttpHeaders.USER_AGENT), BugReportLimits.USER_AGENT_MAX),
				ReportText.optional(context.appVersion(), 64), ReportText.consoleErrors(context.consoleErrors()),
				ScreenshotImage.parse(body.screenshot()));
		return new SubmitResponse(reports.submit(report, ClientIp.of(request)));
	}

}
