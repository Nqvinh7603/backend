package com.vinhnq.api.bugreport.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.bugreport.domain.BugReportFilter;
import com.vinhnq.api.bugreport.domain.BugReportItem;
import com.vinhnq.api.bugreport.domain.BugReportKind;
import com.vinhnq.api.bugreport.domain.BugReportLimits;
import com.vinhnq.api.bugreport.domain.BugReportRateLimitedException;
import com.vinhnq.api.bugreport.domain.BugReportStatus;
import com.vinhnq.api.bugreport.domain.NewBugReport;
import com.vinhnq.api.bugreport.domain.ReportText;
import com.vinhnq.api.bugreport.domain.Screenshot;
import com.vinhnq.api.bugreport.persistence.BugReportRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Góp ý & báo lỗi": anyone may send one (at most {@link BugReportLimits#PER_HOUR} an hour per IP and per account);
 * admins with contributions.review list, read and triage them (audited). The owner gets one mail for the first report
 * of a quiet hour, not one per report (Resend free quota); mentor requests are counted apart from feedback and bugs.
 */
@Service
public class BugReportService {

	private final BugReportRepository reports;

	private final BugReportMails mails;

	private final AuditService audit;

	private final Clock clock;

	private final byte[] key;

	BugReportService(BugReportRepository reports, BugReportMails mails, AuditService audit, Clock clock,
			@Value("${app.internal.content-token:}") String contentToken) {
		this.reports = reports;
		this.mails = mails;
		this.audit = audit;
		this.clock = clock;
		String secret = contentToken == null || contentToken.isBlank() ? "steelreed-dev" : contentToken;
		try {
			this.key = MessageDigest.getInstance("SHA-256")
				.digest(("bug-report-ip:" + secret).getBytes(StandardCharsets.UTF_8));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** @return the new report's id */
	@Transactional
	public long submit(NewBugReport report, String ip) {
		Instant now = clock.instant();
		String ipHash = hash(ip == null ? "none" : ip);
		if (reports.lockAndCountRecent(ipHash, report.userId(), now.minus(BugReportLimits.WINDOW)) >= BugReportLimits.PER_HOUR) {
			throw new BugReportRateLimitedException();
		}
		boolean mentor = report.kind() == BugReportKind.MENTOR;
		boolean quiet = reports.countSince(now.minus(BugReportLimits.MAIL_QUIET), mentor) == 0;
		long id = reports.insert(report, ipHash, now);
		if (quiet) {
			mails.newReport(report, reports.countNew(mentor));
		}
		return id;
	}

	@Transactional(readOnly = true)
	public PageResult<BugReportItem> page(BugReportFilter filter, int page, int size) {
		BugReportRepository.Page result = reports.page(filter, PageResult.offset(page, size), size);
		return new PageResult<>(result.items(), page, size, result.total());
	}

	@Transactional(readOnly = true)
	public BugReportItem detail(long id) {
		return reports.find(id).orElseThrow(() -> new NotFoundException("No report " + id));
	}

	@Transactional(readOnly = true)
	public Optional<Screenshot> screenshot(long id) {
		return reports.screenshot(id);
	}

	/** Sets the triage status and the admin note (blank clears it); audited as bug_report.update. */
	@Transactional
	public BugReportItem update(long adminId, long id, BugReportStatus status, String note) {
		String cleaned = ReportText.optional(note, BugReportLimits.NOTE_MAX);
		if (!reports.update(id, status, cleaned, adminId, clock.instant())) {
			throw new NotFoundException("No report " + id);
		}
		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("status", status.name());
		if (cleaned != null) {
			detail.put("note", cleaned);
		}
		audit.record(adminId, "bug_report.update", "bug_report:" + id, detail);
		return detail(id);
	}

	private String hash(String value) {
		try {
			MessageDigest digest = MessageDigest.getInstance("SHA-256");
			digest.update(key);
			return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

}
