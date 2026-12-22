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
import com.vinhnq.api.newsletter.persistence.StarterMailRepository;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.VnDay;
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
 * and the third Vietnam day after the sign-up day, a member who did not opt out and has not studied that day gets
 * three free questions for the level picked in the onboarding flow (Junior when none), skipping cards already learned,
 * each link tagged {@code ?ref=email-day1|email-day3}. One mail per member and mail ({@code starter_mail_sent}), queued
 * through the outbox inside the send window, within {@link com.vinhnq.api.mail.domain.BulkQuota#studyRoom()} and the
 * one-mail-a-day rule. A mail one of those two stops is held and tried again the next day only, if the member still has
 * not studied ({@code starter_mail_held}). Only those sign-up days are ever looked at, so a deploy or a switch turned
 * back on never mails older members. Like the review reminder it carries no offer, so it leaves the monthly marketing
 * cap alone. Funnel: {@link StarterMailSent} → starter_mail_sent (detail day1 | day3).
 */
@Slf4j
@Service
public class StarterMailService {

	public static final int SIZE = 3;

	/** The mails, by days after the sign-up day. */
	private static final int[] DAYS = { 1, 3 };

	private final StarterMailRepository repository;

	private final MailService mail;

	private final MailComposer composer;

	private final NewsletterService newsletter;

	private final MailAutomations automations;

	private final ContentStatusService content;

	private final StarterMailProperties properties;

	private final ApplicationEventPublisher events;

	private final String baseUrl;

	StarterMailService(StarterMailRepository repository, MailService mail, MailComposer composer,
			NewsletterService newsletter, MailAutomations automations, ContentStatusService content,
			StarterMailProperties properties, ApplicationEventPublisher events, AppProperties app) {
		this.repository = repository;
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
		LocalDate today = VnDay.of(now);
		repository.purgeHeldBefore(today.minusDays(1));
		Run run = new Run(now, today, mail.bulkQuota(now).studyRoom(), content.freeQuestions(now), settings.pageSize());
		// Yesterday's held mails first: today is their last chance.
		for (int day : DAYS) {
			sendAll(run, day, today.minusDays(day + 1), today.minusDays(1));
		}
		for (int day : DAYS) {
			sendAll(run, day, today.minusDays(day), null);
		}
		if (run.sent > 0) {
			log.info("starter-plan mail queued for {} members", run.sent);
		}
		return run.sent;
	}

	/** State of one run. */
	private static final class Run {

		final Instant now;

		final LocalDate today;

		final long room;

		final List<FreeQuestion> pool;

		final int pageSize;

		int sent;

		Run(Instant now, LocalDate today, long room, List<FreeQuestion> pool, int pageSize) {
			this.now = now;
			this.today = today;
			this.room = room;
			this.pool = pool;
			this.pageSize = pageSize;
		}

	}

	/**
	 * Mail {@code day} to the members who signed up on {@code signupDay}. {@code heldOn} null: today is the mail's own
	 * day, and whoever finds no room is held for tomorrow. Otherwise only the mails held that day, which are not held
	 * again.
	 */
	private void sendAll(Run run, int day, LocalDate signupDay, LocalDate heldOn) {
		LocalDate idleDay = heldOn == null ? run.today : heldOn;
		long after = 0;
		List<StarterMailRepository.Candidate> page;
		do {
			page = repository.eligible(day, signupDay, idleDay, heldOn, after, run.pageSize);
			for (StarterMailRepository.Candidate c : page) {
				after = c.userId();
				if (run.sent < run.room && send(c, day, run)) {
					run.sent++;
				}
				else if (heldOn == null) {
					repository.hold(c.userId(), day, run.today);
				}
			}
		}
		while (page.size() == run.pageSize);
	}

	/** @return false when nothing was queued: no questions left for them, or they already had a mail today */
	private boolean send(StarterMailRepository.Candidate c, int day, Run run) {
		String level = c.level() == null ? "junior" : c.level();
		List<FreeQuestion> picks = pick(run.pool, level, repository.cardKeys(c.userId()));
		if (picks.isEmpty() || !repository.claim(c.userId(), day, run.today, level, run.now)) {
			return false;
		}
		MailLocale locale = MailLocale.ofTag(c.locale());
		String ref = "email-day" + day;
		List<StarterPlanMail.Question> questions = picks.stream()
			.map(q -> new StarterPlanMail.Question(locale == MailLocale.EN ? q.titleEn() : q.titleVi(),
					questionUrl(locale, q, ref)))
			.toList();
		if (!mail.enqueueStudy(c.userId(), run.now, composer.starterPlan(locale, c.email(),
				new StarterPlanMail(day, levelName(level), questions), newsletter.unsubscribePageUrl(c.userId(), locale),
				newsletter.oneClickUrl(c.userId())))) {
			repository.unclaim(c.userId(), day);
			return false;
		}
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
