package com.vinhnq.api.bugreport.application;

import com.vinhnq.api.bugreport.domain.BugReportKind;
import com.vinhnq.api.bugreport.domain.NewBugReport;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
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
		String kind = composer.text(report.kind() == BugReportKind.BUG ? "bugReport.kind.bug" : "bugReport.kind.feedback",
				MailLocale.VI);
		String excerpt = report.message().length() > EXCERPT ? report.message().substring(0, EXCERPT) + "…"
				: report.message();
		String page = report.pageUrl() == null ? "—" : report.pageUrl();
		mail.enqueue(composer.notice(MailKinds.BUG_REPORT_ADMIN, "bugReport", MailLocale.VI, to, null,
				"/admin/content/feedback/", List.of(composer.text("bugReport.page", MailLocale.VI, page)), kind, excerpt,
				waiting));
	}

}
