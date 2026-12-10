package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.newsletter.persistence.ReengageRepository;
import com.vinhnq.api.newsletter.persistence.ReviewReminderRepository;
import com.vinhnq.api.newsletter.persistence.StarterMailRepository;
import com.vinhnq.api.newsletter.persistence.WeeklyDigestRepository;
import com.vinhnq.api.shared.config.AppProperties;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Monday evening digest (19:30–21:00 Vietnam time), off until an admin switches it on: to members who consented,
 * were active in the last 30 days and have something to hear (cards learned last week or cards due now): questions
 * learned, streak, cards due, one next step. Once a member a week ({@code weekly_digest_sent}). Counts toward the bulk
 * daily cap together with re-engagement and the review reminder, not toward the monthly marketing cap (no offers).
 */
@Slf4j
@Service
public class WeeklyDigestService {

	static final LocalTime START = LocalTime.of(19, 30);

	static final LocalTime END = LocalTime.of(21, 0);

	static final int PAGE = 200;

	static final String REF = "email-digest";

	private final WeeklyDigestRepository repository;

	private final ReengageRepository reengage;

	private final ReviewReminderRepository reminders;

	private final StarterMailRepository starters;

	private final MailService mail;

	private final MailComposer composer;

	private final MailAutomations automations;

	private final UnsubscribeLinks links;

	private final String baseUrl;

	WeeklyDigestService(WeeklyDigestRepository repository, ReengageRepository reengage,
			ReviewReminderRepository reminders, MailService mail, MailComposer composer, MailAutomations automations,
			UnsubscribeLinks links, AppProperties app, StarterMailRepository starters) {
		this.repository = repository;
		this.starters = starters;
		this.reengage = reengage;
		this.reminders = reminders;
		this.mail = mail;
		this.composer = composer;
		this.automations = automations;
		this.links = links;
		this.baseUrl = app.baseUrl();
	}

	/** @return digests queued by this run */
	@Transactional
	public int run(Instant now) {
		LocalDate today = LocalDate.ofInstant(now, ReengageService.ZONE);
		LocalTime time = LocalTime.ofInstant(now, ReengageService.ZONE);
		if (today.getDayOfWeek() != DayOfWeek.MONDAY || time.isBefore(START) || !time.isBefore(END)
				|| !automations.isEnabled(MailAutomation.WEEKLY_DIGEST)) {
			return 0;
		}
		repository.lockSender();
		Instant dayAgo = now.minus(Duration.ofDays(1));
		long room = mail.bulkQuota().remaining() - reengage.sentSince(dayAgo) - reminders.sentSince(dayAgo)
				- repository.sentSince(dayAgo) - starters.sentSince(dayAgo);
		int sent = 0;
		long after = 0;
		while (sent < room) {
			List<WeeklyDigestRepository.Candidate> page = repository.candidates(now, today, after, PAGE);
			for (WeeklyDigestRepository.Candidate c : page) {
				if (sent >= room) {
					break;
				}
				if ((c.learned() == 0 && c.due() == 0) || !repository.claim(c.userId(), today, now)) {
					continue;
				}
				MailLocale locale = MailLocale.ofTag(c.locale());
				String path = c.due() > 0 ? "/interview/review/" : "/interview/";
				mail.enqueue(composer.weeklyDigest(locale, c.email(), c.learned(), streak(c.activeDays(), today),
						c.due(), ReviewReminderService.minutes(c.due()),
						baseUrl + (locale == MailLocale.EN ? "/en" : "") + path + "?ref=" + REF,
						links.pageUrl(c.userId(), locale), links.oneClickUrl(c.userId())));
				sent++;
			}
			if (page.size() < PAGE) {
				break;
			}
			after = page.getLast().userId();
		}
		if (sent > 0) {
			log.info("weekly digest queued for {} members", sent);
		}
		return sent;
	}

	/** Consecutive days with progress, ending today (or yesterday when nothing yet today). */
	static int streak(List<String> activeDays, LocalDate today) {
		Set<String> days = new HashSet<>(activeDays);
		LocalDate day = days.contains(today.toString()) ? today : today.minusDays(1);
		int streak = 0;
		while (days.contains(day.toString())) {
			streak++;
			day = day.minusDays(1);
		}
		return streak;
	}

}
