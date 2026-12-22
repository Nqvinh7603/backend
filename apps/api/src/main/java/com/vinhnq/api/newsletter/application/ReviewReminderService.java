package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.newsletter.persistence.ReviewReminderRepository;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.VnDay;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The evening review reminder: "Hôm nay có N câu đến hạn ôn, khoảng M phút" to members who did not opt out and have at
 * least one interview card due today (the Today page's rule, computed in SQL over the synced progress store). At most
 * one per member per Vietnam day, queued only inside the evening window, within the daily caps. It stops after
 * {@link #MAX_UNANSWERED} reminders without any studying in between and starts again once the member studies; members
 * idle longer than {@link #ACTIVE} get none (the re-engagement mail is for them), so turning it on for more members
 * never wakes up old accounts. Only progress synced to the account counts: cards kept only in a browser are invisible
 * here.
 */
@Slf4j
@Service
public class ReviewReminderService {

	/** Rough review pace: two cards a minute (read the card, recall, flip). */
	static final int CARDS_PER_MINUTE = 2;

	static final int KEEP_DAYS = 60;

	/** Reminders in a row without studying after which they stop. */
	static final int MAX_UNANSWERED = 3;

	/** Longer than the longest review interval (16 days), so someone who finished their reviews is still reminded. */
	static final Duration ACTIVE = Duration.ofDays(21);

	private final ReviewReminderRepository repository;

	private final MailService mail;

	private final MailComposer composer;

	private final NewsletterService newsletter;

	private final ReviewReminderProperties properties;

	private final MailAutomations automations;

	private final String baseUrl;

	ReviewReminderService(ReviewReminderRepository repository, MailService mail,
			MailComposer composer, NewsletterService newsletter, ReviewReminderProperties properties,
			MailAutomations automations, AppProperties app) {
		this.repository = repository;
		this.mail = mail;
		this.composer = composer;
		this.newsletter = newsletter;
		this.properties = properties;
		this.automations = automations;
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
		LocalDate day = VnDay.of(now);
		repository.purgeAnsweredBefore(day.minusDays(KEEP_DAYS));
		long room = Math.min(mail.bulkQuota(now).studyRoom(), settings.dailyCap() - repository.sentOn(day));
		if (room <= 0) {
			return 0;
		}
		int sent = 0;
		for (ReviewReminderRepository.Candidate c : repository.due(now, now.minus(ACTIVE), MAX_UNANSWERED, (int) room)) {
			if (!repository.claim(c.userId(), day, c.due(), now)) {
				continue;
			}
			MailLocale locale = MailLocale.ofTag(c.locale());
			if (!mail.enqueueStudy(c.userId(), now, composer.reviewReminder(locale, c.email(), c.due(), minutes(c.due()),
					reviewUrl(locale), newsletter.unsubscribePageUrl(c.userId(), locale),
					newsletter.oneClickUrl(c.userId())))) {
				repository.unclaim(c.userId(), day);
				continue;
			}
			sent++;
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
