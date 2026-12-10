package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.ReengageMail;
import com.vinhnq.api.newsletter.domain.ReengageSent;
import com.vinhnq.api.newsletter.persistence.ReengageRepository;
import com.vinhnq.api.newsletter.persistence.ReviewReminderRepository;
import com.vinhnq.api.newsletter.persistence.StarterMailRepository;
import com.vinhnq.api.newsletter.persistence.WeeklyDigestRepository;
import com.vinhnq.api.pro.application.ProTrialProperties;
import com.vinhnq.api.shared.config.AppProperties;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * One email, ever, to a verified member without Pro who consented to marketing mail, signed up and then went quiet for
 * {@link ReengageProperties#inactiveDays()} days: one interview question as the hook (linked with
 * {@code ?ref=email-reengage}, so visits show up in the acquisition sources), the first onboarding step not done yet,
 * and the daily Pro trial. Queued only inside the Vietnam send window, at most {@code hourlyCap} in any rolling hour
 * and never beyond what is left of the bulk daily cap.
 */
@Slf4j
@Service
public class ReengageService {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	/** A well-known free question with a crisp 30-second answer (catalog key topic/slug). */
	public static final String QUESTION = "transactions/transactional-self-invocation-rollback-rules";

	public static final String REF = "email-reengage";

	/** marketing_send kind; counts toward the monthly marketing cap. */
	static final String KIND = "reengage";

	private final ReengageRepository repository;

	private final MailService mail;

	private final MailComposer composer;

	private final NewsletterService newsletter;

	private final ReengageProperties properties;

	private final MailAutomations automations;

	private final ReviewReminderRepository reminders;

	private final WeeklyDigestRepository digests;

	private final StarterMailRepository starters;

	private final ProTrialProperties trial;

	private final ApplicationEventPublisher events;

	private final String baseUrl;

	ReengageService(ReengageRepository repository, MailService mail, MailComposer composer, NewsletterService newsletter,
			ReengageProperties properties, ProTrialProperties trial, ApplicationEventPublisher events,
			MailAutomations automations, ReviewReminderRepository reminders, WeeklyDigestRepository digests,
			AppProperties app, StarterMailRepository starters) {
		this.repository = repository;
		this.starters = starters;
		this.mail = mail;
		this.composer = composer;
		this.newsletter = newsletter;
		this.properties = properties;
		this.automations = automations;
		this.reminders = reminders;
		this.digests = digests;
		this.trial = trial;
		this.events = events;
		this.baseUrl = app.baseUrl();
	}

	/** @return mails queued by this run */
	@Transactional
	public int run(Instant now) {
		return run(now, properties);
	}

	/** {@link #run(Instant)} with explicit settings. */
	@Transactional
	public int run(Instant now, ReengageProperties settings) {
		if (!settings.enabled() || !settings.inWindow(LocalTime.ofInstant(now, ZONE))
				|| !automations.isEnabled(MailAutomation.REENGAGE)) {
			return 0;
		}
		repository.lockSender();
		long room = Math.min(settings.hourlyCap() - repository.sentSince(now.minus(Duration.ofHours(1))),
				mail.bulkQuota().remaining() - repository.sentSince(now.minus(Duration.ofDays(1)))
						- reminders.sentSince(now.minus(Duration.ofDays(1)))
						- digests.sentSince(now.minus(Duration.ofDays(1)))
						- starters.sentSince(now.minus(Duration.ofDays(1))));
		if (room <= 0) {
			return 0;
		}
		Instant cutoff = now.minus(Duration.ofDays(settings.inactiveDays()));
		int sent = 0;
		for (ReengageRepository.Candidate c : repository.eligible(now, cutoff, (int) room)) {
			if (!repository.claim(c.userId(), now, QUESTION, c.pendingStep())) {
				continue;
			}
			MailLocale locale = MailLocale.ofTag(c.locale());
			if (!mail.enqueueMarketing(c.userId(), KIND, null, composer.reengage(locale, c.email(),
					new ReengageMail(questionUrl(locale), c.pendingStep(), trial.answersPerDay()),
					newsletter.unsubscribePageUrl(c.userId(), locale), newsletter.oneClickUrl(c.userId())))) {
				repository.unclaim(c.userId());
				continue;
			}
			events.publishEvent(new ReengageSent(c.userId(), c.pendingStep() == null ? "" : c.pendingStep()));
			sent++;
		}
		if (sent > 0) {
			log.info("re-engagement mail queued for {} members", sent);
		}
		return sent;
	}

	String questionUrl(MailLocale locale) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/interview/" + QUESTION + "/?ref=" + REF;
	}

}
