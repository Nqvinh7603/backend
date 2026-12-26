package com.vinhnq.api.admin.application;

import com.vinhnq.api.admin.domain.EmailOverview;
import com.vinhnq.api.admin.domain.MailLog;
import com.vinhnq.api.mail.domain.TestSendLimitException;
import com.vinhnq.api.admin.persistence.EmailStatsRepository;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailProperties;
import com.vinhnq.api.mail.application.MailSamples;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.domain.AppUser;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The admin Email screen: provider quota (Resend free tier: 100 a day, 3,000 a month, all mail), the automated mails with
 * their switches, the consented audience and the send log. Days and months are Vietnam calendar ones.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AdminEmailService {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	/** Test sends per admin in any rolling hour. */
	public static final int TEST_SENDS_PER_HOUR = 5;

	/** Log filter value for test sends. */
	public static final String TEST_TYPE = "test";

	static final int TREND_WEEKS = 8;

	private static final Set<String> STATUSES = Set.of("SENT", "FAILED", "PENDING");

	private final EmailStatsRepository stats;

	private final MailAutomations automations;

	private final MailSamples samples;

	private final MailService mail;

	private final MailProperties properties;

	private final AuditService audit;

	@Transactional(readOnly = true)
	public EmailOverview overview(Instant now) {
		return new EmailOverview(quota(now), automations(now), audience(now));
	}

	@Transactional(readOnly = true)
	public EmailOverview.Quota quota(Instant now) {
		LocalDate today = LocalDate.ofInstant(now, ZONE);
		LocalDate month = today.withDayOfMonth(1);
		EmailOverview.Usage day = stats.usage(start(today), start(today.plusDays(1)), MailKinds.MARKETING);
		EmailOverview.Usage monthUsage = stats.usage(start(month), start(month.plusMonths(1)), MailKinds.MARKETING);
		return new EmailOverview.Quota(day, monthUsage, properties.providerDailyLimit(),
				properties.providerMonthlyLimit(), mail.bulkQuota(now).sentLast24h(),
				properties.bulkDailyCap(), stats.pending());
	}

	private List<EmailOverview.Automation> automations(Instant now) {
		Map<String, EmailStatsRepository.KindStats> byKind = stats
			.kindStats(start(LocalDate.ofInstant(now, ZONE)), now.minus(Duration.ofDays(7)));
		Map<MailAutomation, Boolean> states = automations.states();
		List<EmailOverview.Automation> rows = new ArrayList<>();
		for (MailAutomation a : MailAutomation.values()) {
			long today = 0;
			long week = 0;
			long failed = 0;
			Instant last = null;
			for (String kind : a.kinds()) {
				EmailStatsRepository.KindStats s = byKind.get(kind);
				if (s == null) {
					continue;
				}
				today += s.today();
				week += s.week();
				failed += s.failed();
				last = last == null || (s.lastSent() != null && s.lastSent().isAfter(last)) ? s.lastSent() : last;
			}
			rows.add(new EmailOverview.Automation(a.key(), a.mode().name(), states.get(a), a.marketing(), a.kinds(),
					today, week, failed, last));
		}
		return rows;
	}

	private EmailOverview.Audience audience(Instant now) {
		LocalDate monday = LocalDate.ofInstant(now, ZONE).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		List<LocalDate> weeks = new ArrayList<>();
		for (int i = TREND_WEEKS - 1; i >= 0; i--) {
			weeks.add(monday.minusWeeks(i));
		}
		return stats.audience(now.minus(Duration.ofDays(7)), now.minus(Duration.ofDays(30)), weeks);
	}

	/**
	 * @param viewer the site owner sees full addresses, every other role masked ones
	 * @param type an automation key ({@code welcome}, {@code auth}…) or {@value #TEST_TYPE}; null = every kind
	 * @param status SENT, FAILED or PENDING; null = any
	 */
	@Transactional(readOnly = true)
	public MailLog.Page log(AppUser viewer, String type, String status, int offset, int size) {
		List<String> kinds = null;
		if (type != null && !type.isBlank()) {
			kinds = TEST_TYPE.equals(type) ? List.of(MailKinds.ADMIN_TEST) : automation(type).kinds();
		}
		String state = status == null || status.isBlank() ? null : status.toUpperCase(java.util.Locale.ROOT);
		if (state != null && !STATUSES.contains(state)) {
			throw new InvalidInputException("Unknown status: " + status);
		}
		MailLog.Page page = stats.log(kinds, state, offset, size);
		return viewer.role().isOwner() ? page : page.masked();
	}

	@Transactional(readOnly = true)
	public MailLog.Entry logEntry(AppUser viewer, long id) {
		MailLog.Entry entry = stats.logEntry(id).orElseThrow(() -> new NotFoundException("No such mail"));
		return viewer.role().isOwner() ? entry : entry.masked();
	}

	/** The real template with sample data, addressed to the admin; nothing is queued. */
	@Transactional(readOnly = true)
	public MailMessage preview(AppUser admin, String key, MailLocale locale) {
		return samples.sample(automation(key), locale, admin.email());
	}

	/**
	 * Queues the sample to the signed-in admin's own address (never anyone else), at most {@link #TEST_SENDS_PER_HOUR}
	 * an hour.
	 *
	 * @throws TestSendLimitException when the hourly limit is used up
	 */
	@Transactional
	public MailMessage sendTest(AppUser admin, String key, MailLocale locale) {
		MailAutomation automation = automation(key);
		if (mail.isThrottled(admin.email(), MailKinds.ADMIN_TEST, TEST_SENDS_PER_HOUR, Duration.ofHours(1))) {
			throw new TestSendLimitException(TEST_SENDS_PER_HOUR);
		}
		MailMessage message = samples.test(automation, locale, admin.email());
		mail.enqueue(message);
		audit.record(admin.id(), "mail.test_send", "mail_automation:" + automation.key(),
				Map.of("locale", locale.tag()));
		return message;
	}

	@Transactional
	public boolean setEnabled(long actorId, String key, boolean enabled) {
		return automations.setEnabled(actorId, automation(key), enabled);
	}

	private static MailAutomation automation(String key) {
		return MailAutomation.byKey(key).orElseThrow(() -> new NotFoundException("No such mail type: " + key));
	}

	private static Instant start(LocalDate day) {
		return day.atStartOfDay(ZONE).toInstant();
	}

}
