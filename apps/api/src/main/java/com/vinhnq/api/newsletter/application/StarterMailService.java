package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.FreeQuestion;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.StarterPlanMail;
import com.vinhnq.api.newsletter.domain.StarterMailSent;
import com.vinhnq.api.newsletter.persistence.ReengageRepository;
import com.vinhnq.api.newsletter.persistence.ReviewReminderRepository;
import com.vinhnq.api.newsletter.persistence.StarterMailRepository;
import com.vinhnq.api.newsletter.persistence.WeeklyDigestRepository;
import com.vinhnq.api.shared.config.AppProperties;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Day-1 and Day-3 "3 câu hôm nay cho level X" (09/12/2026; 68% of new members did nothing after sign-up): on the first
 * and the third Vietnam day after the sign-up day, a member who consented to email and has not studied that day gets
 * three free questions for the level picked in the onboarding flow (Junior when none), skipping cards already learned,
 * each link tagged {@code ?ref=email-day1|email-day3}. One mail per member and mail ({@code starter_mail_sent}), queued
 * through the outbox inside the send window and never past what is left of the daily bulk cap once newsletter,
 * re-engagement, review reminders and weekly digests are counted. Like the review reminder it carries no offer, so it
 * leaves the monthly marketing cap alone. Funnel: {@link StarterMailSent} → starter_mail_sent (detail day1 | day3).
 */
@Slf4j
@Service
public class StarterMailService {

	public static final int SIZE = 3;

	private final StarterMailRepository repository;

	private final ReengageRepository reengage;

	private final ReviewReminderRepository reminders;

	private final WeeklyDigestRepository digests;

	private final MailService mail;

	private final MailComposer composer;

	private final NewsletterService newsletter;

	private final MailAutomations automations;

	private final ContentStatusService content;

	private final StarterMailProperties properties;

	private final ApplicationEventPublisher events;

	private final String baseUrl;

	StarterMailService(StarterMailRepository repository, ReengageRepository reengage,
			ReviewReminderRepository reminders, WeeklyDigestRepository digests, MailService mail, MailComposer composer,
			NewsletterService newsletter, MailAutomations automations, ContentStatusService content,
			StarterMailProperties properties, ApplicationEventPublisher events, AppProperties app) {
		this.repository = repository;
		this.reengage = reengage;
		this.reminders = reminders;
		this.digests = digests;
		this.mail = mail;
		this.composer = composer;
		this.newsletter = newsletter;
		this.automations = automations;
		this.content = content;
		this.properties = properties;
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
	public int run(Instant now, StarterMailProperties settings) {
		if (!settings.enabled() || !settings.inWindow(LocalTime.ofInstant(now, ReengageService.ZONE))
				|| !automations.isEnabled(MailAutomation.STARTER_PLAN)) {
			return 0;
		}
		repository.lockSender();
		Instant dayAgo = now.minus(Duration.ofDays(1));
		long room = mail.bulkQuota().remaining() - reengage.sentSince(dayAgo) - reminders.sentSince(dayAgo)
				- digests.sentSince(dayAgo) - repository.sentSince(dayAgo);
		if (room <= 0) {
			return 0;
		}
		LocalDate today = LocalDate.ofInstant(now, ReengageService.ZONE);
		Instant dayStart = today.atStartOfDay(ReengageService.ZONE).toInstant();
		List<FreeQuestion> pool = content.freeQuestions(now);
		int sent = 0;
		for (int day : new int[] { 1, 3 }) {
			LocalDate signupDay = today.minusDays(day);
			Instant signupStart = signupDay.atStartOfDay(ReengageService.ZONE).toInstant();
			Instant signupEnd = signupDay.plusDays(1).atStartOfDay(ReengageService.ZONE).toInstant();
			long after = 0;
			while (sent < room) {
				List<StarterMailRepository.Candidate> page = repository.eligible(day, today, dayStart, signupStart,
						signupEnd, after, settings.pageSize());
				for (StarterMailRepository.Candidate c : page) {
					if (sent >= room) {
						break;
					}
					if (send(c, day, today, now, pool)) {
						sent++;
					}
				}
				if (page.size() < settings.pageSize()) {
					break;
				}
				after = page.getLast().userId();
			}
		}
		if (sent > 0) {
			log.info("starter-plan mail queued for {} members", sent);
		}
		return sent;
	}

	private boolean send(StarterMailRepository.Candidate c, int day, LocalDate today, Instant now,
			List<FreeQuestion> pool) {
		String level = c.level() == null ? "junior" : c.level();
		List<FreeQuestion> picks = pick(pool, level, repository.cardKeys(c.userId()));
		if (picks.isEmpty() || !repository.claim(c.userId(), day, today, level, now)) {
			return false;
		}
		MailLocale locale = MailLocale.ofTag(c.locale());
		String ref = "email-day" + day;
		List<StarterPlanMail.Question> questions = picks.stream()
			.map(q -> new StarterPlanMail.Question(locale == MailLocale.EN ? q.titleEn() : q.titleVi(),
					questionUrl(locale, q, ref)))
			.toList();
		mail.enqueue(composer.starterPlan(locale, c.email(), new StarterPlanMail(day, levelName(level), questions),
				newsletter.unsubscribePageUrl(c.userId(), locale), newsletter.oneClickUrl(c.userId())));
		events.publishEvent(new StarterMailSent(c.userId(), day));
		return true;
	}

	/**
	 * Up to {@link #SIZE} free questions for the onboarding level ({@code middle} is the catalog's {@code mid}), one
	 * per topic first, then more of the same level, then Junior ones; never a card the member already has.
	 */
	static List<FreeQuestion> pick(List<FreeQuestion> pool, String level, Set<String> learned) {
		String catalogLevel = "middle".equals(level) ? "mid" : level;
		List<FreeQuestion> fresh = pool.stream().filter(q -> !learned.contains("kb-" + q.slug())).toList();
		List<FreeQuestion> picked = new ArrayList<>();
		Set<String> topics = new HashSet<>();
		for (FreeQuestion q : fresh) {
			if (picked.size() < SIZE && catalogLevel.equals(q.level()) && topics.add(q.topic())) {
				picked.add(q);
			}
		}
		for (String fallback : new String[] { catalogLevel, "junior" }) {
			for (FreeQuestion q : fresh) {
				if (picked.size() < SIZE && fallback.equals(q.level()) && !picked.contains(q)) {
					picked.add(q);
				}
			}
		}
		return picked;
	}

	static String levelName(String level) {
		return switch (level) {
			case "middle" -> "Middle";
			case "senior" -> "Senior";
			default -> "Junior";
		};
	}

	String questionUrl(MailLocale locale, FreeQuestion q, String ref) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/interview/" + q.topic() + "/" + q.slug() + "/?ref="
				+ ref;
	}

}
