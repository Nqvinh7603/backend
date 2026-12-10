package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.CampaignMail;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMarkdown;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.mail.domain.NewPostMail;
import com.vinhnq.api.mail.domain.ReengageMail;
import com.vinhnq.api.mail.domain.StarterPlanMail;
import com.vinhnq.api.mail.domain.WelcomeMail;
import com.vinhnq.api.shared.config.AppProperties;
import java.net.URI;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Builds every email the site sends (HTML + text) from the shared Thymeleaf layout: logo header, one call to
 * action, fallback link, footer saying why the recipient got it. Values are HTML-escaped by the templates.
 */
@Component
public class MailComposer {

	/** 64×64 PNG of the navy "B" mark, shown at 32×32; served by the web app from {@code public/email}. */
	static final String LOGO_PATH = "/email/logo@2x.png";

	private final MailRenderer renderer;

	private final String baseUrl;

	MailComposer(MailRenderer renderer, AppProperties app) {
		this.renderer = renderer;
		this.baseUrl = app.baseUrl();
	}

	public MailMessage verifyEmail(MailLocale locale, String to, String name, String link, Duration ttl) {
		return action(MailKinds.VERIFY_EMAIL, "verify", locale, to, link,
				List.of(greeting(locale, name), m("verify.body", locale)), m("verify.note", locale, ttl.toHours()),
				m("verify.reason", locale), m("verify.preheader", locale));
	}

	public MailMessage resetPassword(MailLocale locale, String to, String name, String link, Duration ttl) {
		return action(MailKinds.RESET_PASSWORD, "reset", locale, to, link,
				List.of(greeting(locale, name), m("reset.body", locale)), m("reset.note", locale, ttl.toMinutes()),
				m("reset.reason", locale), m("reset.preheader", locale));
	}

	public MailMessage invite(MailLocale locale, String to, String inviterName, String role, String link,
			Duration ttl) {
		String inviter = inviterName == null || inviterName.isBlank() ? m("invite.defaultInviter", locale)
				: inviterName;
		return action(MailKinds.INVITE, "invite", locale, to, link,
				List.of(m("invite.body", locale, inviter, role), m("invite.body2", locale)),
				m("invite.note", locale, ttl.toDays()), m("invite.reason", locale, inviter),
				m("invite.preheader", locale, inviter, role));
	}

	/**
	 * @param unsubscribePageUrl web page that unsubscribes in one click (footer link)
	 * @param oneClickUrl API endpoint for the RFC 8058 POST (List-Unsubscribe header)
	 */
	public MailMessage newPost(MailLocale locale, String to, NewPostMail post, String unsubscribePageUrl,
			String oneClickUrl) {
		Map<String, Object> model = common(locale, m("newPost.subject", locale, post.title()),
				post.description() == null || post.description().isBlank() ? post.title() : post.description(),
				m("newPost.reason", locale));
		model.put("title", post.title());
		model.put("description", post.description());
		model.put("postUrl", post.postUrl());
		model.put("coverUrl", post.coverUrl());
		model.put("coverDarkUrl", post.coverUrl() == null ? null : post.coverDarkUrl());
		model.put("unsubscribeUrl", unsubscribePageUrl);
		model.put("settingsUrl", settingsUrl(locale));
		MailRenderer.Rendered rendered = renderer.render("new-post", locale, model);
		return new MailMessage(MailKinds.NEW_POST, to, (String) model.get("subject"), rendered.html(),
				rendered.text(), oneClickUrl);
	}

	/**
	 * The one-time mail to a member inactive for a few days: an interview question as the hook, the next onboarding
	 * step and the daily Pro trial. Marketing mail, so it carries the one-click unsubscribe (footer + header).
	 */
	public MailMessage reengage(MailLocale locale, String to, ReengageMail mail, String unsubscribePageUrl,
			String oneClickUrl) {
		Map<String, Object> model = common(locale, m("reengage.subject", locale), m("reengage.preheader", locale),
				m("reengage.reason", locale));
		model.put("questionUrl", mail.questionUrl());
		model.put("stepLine", mail.pendingStep() == null ? null : m("reengage.step." + mail.pendingStep(), locale));
		model.put("trialLine", m("reengage.trial", locale, mail.trialUsesPerDay()));
		model.put("unsubscribeUrl", unsubscribePageUrl);
		model.put("unsubscribeLabel", m("reengage.unsubscribe", locale));
		MailRenderer.Rendered rendered = renderer.render("reengage", locale, model);
		return new MailMessage(MailKinds.REENGAGE, to, (String) model.get("subject"), rendered.html(), rendered.text(),
				oneClickUrl);
	}

	/**
	 * The evening review reminder: how many interview cards are due today and roughly how long they take, one button
	 * to the review screen. Sent only with consent, so it carries the one-click unsubscribe (footer + header). No
	 * offers in it: it does not count toward the monthly marketing cap.
	 *
	 * @param reviewUrl absolute link to the review screen, already in the member's language
	 */
	public MailMessage reviewReminder(MailLocale locale, String to, int due, int minutes, String reviewUrl,
			String unsubscribePageUrl, String oneClickUrl) {
		Map<String, Object> model = common(locale, m("reminder.subject", locale, due, minutes),
				m("reminder.preheader", locale, due, minutes), m("reminder.reason", locale));
		model.put("heading", m("reminder.heading", locale, due, minutes));
		model.put("lines", List.of(m("reminder.body", locale, due, minutes)));
		model.put("url", reviewUrl);
		model.put("label", m("reminder.cta", locale));
		model.put("note", m("reminder.note", locale));
		model.put("unsubscribeUrl", unsubscribePageUrl);
		model.put("unsubscribeLabel", m("reminder.unsubscribe", locale));
		MailRenderer.Rendered rendered = renderer.render("action", locale, model);
		return new MailMessage(MailKinds.REVIEW_REMINDER, to, (String) model.get("subject"), rendered.html(),
				rendered.text(), oneClickUrl);
	}

	/**
	 * Day-1 / Day-3 "3 câu hôm nay cho level X": three free questions for the member's level, each a link. Sent only with
	 * consent, so it carries the one-click unsubscribe (footer + header). No offers in it: like the review reminder it
	 * does not count toward the monthly marketing cap.
	 */
	public MailMessage starterPlan(MailLocale locale, String to, StarterPlanMail mail, String unsubscribePageUrl,
			String oneClickUrl) {
		int day = mail.mail() == 3 ? 3 : 1;
		Map<String, Object> model = common(locale, m("starter.subject." + day, locale, mail.level()),
				m("starter.preheader", locale), m("starter.reason", locale));
		model.put("heading", m("starter.heading." + day, locale, mail.level()));
		model.put("lead", m("starter.lead", locale));
		model.put("questions",
				mail.questions().stream().map(q -> Map.of("title", q.title(), "url", q.url())).toList());
		model.put("note", m("starter.note", locale));
		model.put("unsubscribeUrl", unsubscribePageUrl);
		model.put("unsubscribeLabel", m("starter.unsubscribe", locale));
		MailRenderer.Rendered rendered = renderer.render("starter-plan", locale, model);
		return new MailMessage(MailKinds.STARTER_PLAN, to, (String) model.get("subject"), rendered.html(),
				rendered.text(), oneClickUrl);
	}

	/**
	 * An offer or announcement campaign: the admin's Markdown body (escaped, see {@link MailMarkdown}), the Pro offer
	 * box when there is one, an optional button. Marketing mail: one-click unsubscribe in the footer and the header.
	 */
	public MailMessage campaign(String kind, MailLocale locale, String to, CampaignMail mail, String unsubscribePageUrl,
			String oneClickUrl) {
		return campaignMessage(kind, locale, to, mail, "campaign.reason", unsubscribePageUrl, oneClickUrl);
	}

	/**
	 * Monday evening digest: questions learned last week, the streak, cards due, one next step (review when cards are
	 * due, else learn). Consent-based, with the one-click unsubscribe.
	 *
	 * @param url absolute link of the next step, already in the member's language and tagged
	 */
	public MailMessage weeklyDigest(MailLocale locale, String to, int learned, int streak, int due, int minutes,
			String url, String unsubscribePageUrl, String oneClickUrl) {
		List<String> lines = new java.util.ArrayList<>();
		if (learned > 0) {
			lines.add("- " + m("digest.learned", locale, learned));
		}
		if (streak > 1) {
			lines.add("- " + m("digest.streak", locale, streak));
		}
		if (due > 0) {
			lines.add("- " + m("digest.due", locale, due));
		}
		String next = due > 0 ? m("digest.next.review", locale, due, minutes) : m("digest.next.learn", locale);
		String body = String.join("\n", lines) + "\n\n**" + next + "**";
		CampaignMail mail = new CampaignMail(m("digest.subject", locale), m("digest.heading", locale, learned), body, url,
				m(due > 0 ? "digest.cta.review" : "digest.cta.learn", locale), null);
		return campaignMessage(MailKinds.WEEKLY_DIGEST, locale, to, mail, "digest.reason", unsubscribePageUrl,
				oneClickUrl);
	}

	private MailMessage campaignMessage(String kind, MailLocale locale, String to, CampaignMail mail, String reasonKey,
			String unsubscribePageUrl, String oneClickUrl) {
		String bodyText = MailMarkdown.text(mail.body());
		String preheader = bodyText.isBlank() ? mail.subject() : bodyText.lines().findFirst().orElse(mail.subject());
		Map<String, Object> model = common(locale, mail.subject(),
				preheader.length() > 140 ? preheader.substring(0, 140) : preheader, m(reasonKey, locale));
		model.put("heading", mail.heading() == null || mail.heading().isBlank() ? null : mail.heading());
		model.put("bodyHtml", MailMarkdown.html(mail.body()));
		model.put("bodyText", bodyText);
		model.put("offerLines", null);
		model.put("offerCode", null);
		model.put("offerCodeLabel", m("campaign.offer.codeLabel", locale));
		CampaignMail.Offer offer = mail.offer();
		if (offer != null) {
			List<String> offerLines = new java.util.ArrayList<>();
			offerLines.add(m("campaign.offer.price", locale, offer.planName(), vnd(locale, offer.priceVnd()),
					vnd(locale, offer.regularVnd())));
			if (offer.code() == null) {
				offerLines.add(m("campaign.offer.auto", locale));
			}
			offerLines.add(offer.endsAt() == null ? m("campaign.offer.open", locale)
					: m("campaign.offer.ends", locale, offer.daysLeft() == null ? 0 : offer.daysLeft(),
							java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy")
								.format(offer.endsAt().minusMillis(1).atZone(MarketingCap.ZONE))));
			model.put("offerLines", offerLines);
			model.put("offerCode", offer.code());
		}
		model.put("url", mail.ctaUrl());
		model.put("label", mail.ctaLabel());
		model.put("unsubscribeUrl", unsubscribePageUrl);
		model.put("unsubscribeLabel", m("campaign.unsubscribe", locale));
		MailRenderer.Rendered rendered = renderer.render("campaign", locale, model);
		return new MailMessage(kind, to, mail.subject(), rendered.html(), rendered.text(), oneClickUrl);
	}

	/** {@code 39.000 ₫} in Vietnamese, {@code 39,000 VND} in English. */
	public String vnd(MailLocale locale, int amount) {
		return locale == MailLocale.EN ? String.format(java.util.Locale.US, "%,d VND", amount)
				: String.format(java.util.Locale.forLanguageTag("vi-VN"), "%,d ₫", amount);
	}

	/**
	 * The transactional welcome mail sent once after sign-up: one line, three starter links, one neutral line about the
	 * daily trial. No promotion, no unsubscribe (it is not marketing mail).
	 */
	public MailMessage welcome(MailLocale locale, String to, WelcomeMail mail) {
		Map<String, Object> model = common(locale, m("welcome.subject", locale), m("welcome.preheader", locale),
				m("welcome.reason", locale));
		model.put("questionUrl", mail.questionUrl());
		model.put("simulationUrl", mail.simulationUrl());
		model.put("sqlUrl", mail.sqlUrl());
		model.put("trialLine", m("welcome.trial", locale, mail.trialUsesPerDay()));
		MailRenderer.Rendered rendered = renderer.render("welcome", locale, model);
		return new MailMessage(MailKinds.WELCOME, to, (String) model.get("subject"), rendered.html(), rendered.text());
	}

	/**
	 * A one-button notice (Pro tier mails): copy under {@code <prefix>.*} ({@code subject, preheader, heading, body,
	 * cta, note, reason}), each formatted with {@code args}. {@code path} is a site path ({@code /me/}); the English
	 * prefix is added for EN. {@code extraLines} (already localized or user text, escaped by the template) follow
	 * the body. A null {@code name} skips the greeting.
	 */
	public MailMessage notice(String kind, String prefix, MailLocale locale, String to, String name, String path,
			List<String> extraLines, Object... args) {
		return quotedNotice(kind, prefix, locale, to, name, path, extraLines, null, args);
	}

	/**
	 * {@link #notice} plus an optional {@code quote} (already localized, may hold user text, escaped by the template)
	 * set off under the body, e.g. the admin's message on a Pro grant. Null = no quote.
	 */
	public MailMessage quotedNotice(String kind, String prefix, MailLocale locale, String to, String name,
			String path, List<String> extraLines, String quote, Object... args) {
		Map<String, Object> model = common(locale, m(prefix + ".subject", locale, args),
				m(prefix + ".preheader", locale, args), m(prefix + ".reason", locale, args));
		List<String> lines = new java.util.ArrayList<>();
		if (name != null) {
			lines.add(greeting(locale, name));
		}
		lines.add(m(prefix + ".body", locale, args));
		lines.addAll(extraLines);
		model.put("heading", m(prefix + ".heading", locale, args));
		model.put("lines", lines);
		model.put("url", baseUrl + (locale == MailLocale.EN ? "/en" : "") + path);
		model.put("label", m(prefix + ".cta", locale, args));
		model.put("note", m(prefix + ".note", locale, args));
		model.put("quote", quote);
		MailRenderer.Rendered rendered = renderer.render("action", locale, model);
		return new MailMessage(kind, to, (String) model.get("subject"), rendered.html(), rendered.text());
	}

	/** A localized line of copy (for lines passed to {@link #notice}). */
	public String text(String key, MailLocale locale, Object... args) {
		return m(key, locale, args);
	}

	/** The account page where the newsletter can be switched on and off. */
	public String settingsUrl(MailLocale locale) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/me/";
	}

	private MailMessage action(String kind, String prefix, MailLocale locale, String to, String link,
			List<String> lines, String note, String reason, String preheader) {
		Map<String, Object> model = common(locale, m(prefix + ".subject", locale), preheader, reason);
		model.put("heading", m(prefix + ".heading", locale));
		model.put("lines", lines);
		model.put("url", link);
		model.put("label", m(prefix + ".cta", locale));
		model.put("note", note);
		MailRenderer.Rendered rendered = renderer.render("action", locale, model);
		return new MailMessage(kind, to, (String) model.get("subject"), rendered.html(), rendered.text());
	}

	private Map<String, Object> common(MailLocale locale, String subject, String preheader, String reason) {
		Map<String, Object> model = new HashMap<>();
		model.put("subject", subject);
		model.put("preheader", preheader);
		model.put("baseUrl", baseUrl);
		model.put("siteHost", URI.create(baseUrl).getHost());
		model.put("logoUrl", baseUrl + LOGO_PATH);
		model.put("footerReason", reason);
		model.put("unsubscribeUrl", null);
		model.put("unsubscribeLabel", null);
		model.put("settingsUrl", null);
		model.put("quote", null);
		return model;
	}

	private String greeting(MailLocale locale, String name) {
		return m("greeting", locale, name == null || name.isBlank() ? m("greeting.fallback", locale) : name.strip());
	}

	private String m(String key, MailLocale locale, Object... args) {
		return renderer.message(key, locale, args);
	}

}
