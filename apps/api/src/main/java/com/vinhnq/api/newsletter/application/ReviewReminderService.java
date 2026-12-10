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
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The evening review reminder: "Hôm nay có N câu đến hạn ôn, khoảng M phút" to members who consented to email and have
 * at least one interview card due (the Today page's rule, computed in SQL over the synced progress store). At most
 * one per member per Vietnam day ({@code review_reminder_sent}), queued only inside the evening window, and never past
 * what is left of the daily mail cap once newsletter and re-engagement mails are counted. Members are read in keyset
 * pages by id. Only progress synced to the account counts: cards kept only in a browser are invisible here.
 */
@Slf4j
@Service
public class ReviewReminderService {

	/** Rough review pace: two cards a minute (read the card, recall, flip). */
	static final int CARDS_PER_MINUTE = 2;

	static final int KEEP_DAYS = 60;

	private final ReviewReminderRepository repository;

	private final ReengageRepository reengage;

	private final MailService mail;

	private final MailComposer composer;

	private final NewsletterService newsletter;

	private final ReviewReminderProperties properties;

	private final MailAutomations automations;

	private final WeeklyDigestRepository digests;

	private final StarterMailRepository starters;

	private final String baseUrl;

	ReviewReminderService(ReviewReminderRepository repository, ReengageRepository reengage, MailService mail,
			MailComposer composer, NewsletterService newsletter, ReviewReminderProperties properties,
			MailAutomations automations, WeeklyDigestRepository digests, AppProperties app,
			StarterMailRepository starters) {
		this.repository = repository;
		this.starters = starters;
		this.reengage = reengage;
		this.mail = mail;
		this.composer = composer;
		this.newsletter = newsletter;
		this.properties = properties;
		this.automations = automations;
		this.digests = digests;
		this.baseUrl = app.baseUrl();
	}

	/** @return reminders queued by this run */
	@Transactional
	public int run(Instant now) {
		return run(now, properties);
	}

	/** {@link #run(Instant)} with explicit settings. */
	@Transactional
	public int run(Instant now, ReviewReminderProperties settings) {
		if (!settings.enabled() || !settings.inWindow(LocalTime.ofInstant(now, ReengageService.ZONE))
				|| !automations.isEnabled(MailAutomation.REVIEW_REMINDER)) {
			return 0;
		}
		repository.lockSender();
		Instant dayAgo = now.minus(Duration.ofDays(1));
		long room = mail.bulkQuota().remaining() - reengage.sentSince(dayAgo) - repository.sentSince(dayAgo)
				- digests.sentSince(dayAgo) - starters.sentSince(dayAgo);
		LocalDate day = LocalDate.ofInstant(now, ReengageService.ZONE);
		repository.purgeBefore(day.minusDays(KEEP_DAYS));
		int sent = 0;
		long after = 0;
		while (sent < room) {
			List<ReviewReminderRepository.Candidate> page = repository.due(now, day, after, settings.pageSize());
			for (ReviewReminderRepository.Candidate c : page) {
				if (sent >= room) {
					break;
				}
				if (!repository.claim(c.userId(), day, c.due(), now)) {
					continue;
				}
				MailLocale locale = MailLocale.ofTag(c.locale());
				mail.enqueue(composer.reviewReminder(locale, c.email(), c.due(), minutes(c.due()), reviewUrl(locale),
						newsletter.unsubscribePageUrl(c.userId(), locale), newsletter.oneClickUrl(c.userId())));
				sent++;
			}
			if (page.size() < settings.pageSize()) {
				break;
			}
			after = page.getLast().userId();
		}
		if (sent > 0) {
			log.info("review reminder queued for {} members", sent);
		}
		return sent;
	}

	/** Minutes for {@code due} cards, at least one. */
	static int minutes(int due) {
		return Math.max(1, (due + CARDS_PER_MINUTE - 1) / CARDS_PER_MINUTE);
	}

	String reviewUrl(MailLocale locale) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/interview/review/?ref=email-review";
	}

}
