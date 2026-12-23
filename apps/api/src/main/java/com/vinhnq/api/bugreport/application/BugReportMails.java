package com.vinhnq.api.bugreport.application;

import com.vinhnq.api.bugreport.domain.BugReportKind;
import com.vinhnq.api.bugreport.domain.NewBugReport;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import java.util.ArrayList;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The owner's notice of a new report (Vietnamese, to ADMIN_NOTIFY_EMAIL), queued in the caller's transaction. Only the
 * first report of a quiet hour sends one, with the number still waiting; the admin can switch it off on the Email page.
 */
@Component
class BugReportMails {

	static final int EXCERPT = 160;

	private final MailService mail;

	private final MailComposer composer;

	private final MailAutomations automations;

	private final String to;

	BugReportMails(MailService mail, MailComposer composer, MailAutomations automations,
			@Value("${app.pro.admin-notify-email:contact@steelreed.com}") String to) {
		this.mail = mail;
		this.composer = composer;
		this.automations = automations;
		this.to = to;
	}

	void newReport(NewBugReport report, long waiting) {
		if (!automations.isEnabled(MailAutomation.BUG_REPORT)) {
			return;
		}
		mail.enqueue(report.kind() == BugReportKind.MENTOR ? mentorRequest(report, waiting) : feedback(report, waiting));
	}

	private MailMessage feedback(NewBugReport report, long waiting) {
		String kind = composer.text(report.kind() == BugReportKind.BUG ? "bugReport.kind.bug" : "bugReport.kind.feedback",
				MailLocale.VI);
		String page = report.pageUrl() == null ? "—" : report.pageUrl();
		return composer.notice(MailKinds.BUG_REPORT_ADMIN, "bugReport", MailLocale.VI, to, null,
				"/admin/content/feedback/", List.of(composer.text("bugReport.page", MailLocale.VI, page)), kind,
				excerpt(report), waiting);
	}

	/** Holds everything the person wrote and how to reach them, so the owner can answer without opening the admin area. */
	private MailMessage mentorRequest(NewBugReport report, long waiting) {
		List<String> lines = new ArrayList<>();
		lines.add(composer.text("mentorRequest.email", MailLocale.VI, report.email()));
		if (report.steps() != null) {
			report.steps().lines().filter(line -> !line.isBlank()).forEach(lines::add);
		}
		return composer.quotedNotice(MailKinds.BUG_REPORT_ADMIN, "mentorRequest", MailLocale.VI, to, null,
				"/admin/content/feedback/?kind=MENTOR", lines, report.message(), excerpt(report), waiting);
	}

	/** One line, for the subject. */
	private static String excerpt(NewBugReport report) {
		String line = report.message().replaceAll("\\s+", " ");
		return line.length() > EXCERPT ? line.substring(0, EXCERPT) + "…" : line;
	}

}
