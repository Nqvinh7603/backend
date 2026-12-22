package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.CampaignMail;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.newsletter.persistence.MailAudience;
import com.vinhnq.api.pro.application.ExpiryOfferService;
import com.vinhnq.api.pro.application.OfferService;
import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.ExpiryOffer;
import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The one trial-expiry offer mail ({@link ExpiryOffer}): to a member whose free Pro just ended, who never paid and who
 * did not opt out. While the public price of the plan is as low or lower, the mail names that price instead. Marketing mail: one-click unsubscribe, counted in the monthly marketing
 * cap. Queued only {@link #FROM}–{@link #UNTIL} Vietnam time, at most {@link #DAILY_CAP} in any rolling 24 hours, never
 * beyond what is left of the bulk daily cap ({@code MAIL_BULK_DAILY_CAP}, 40 in prod) and never when the provider's
 * daily allowance is down to {@link #PROVIDER_RESERVE} (sign-in and payment mail first). A member the window or the
 * caps miss simply gets no mail; the offer still shows on the site.
 */
@Slf4j
@Service
public class ExpiryOfferMailService {

	static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	static final LocalTime FROM = LocalTime.of(8, 0);

	static final LocalTime UNTIL = LocalTime.of(21, 30);

	static final int DAILY_CAP = 15;

	static final long PROVIDER_RESERVE = 20;

	/** marketing_send kind; counts toward the monthly marketing cap. */
	static final String KIND = "pro_expiry_offer";

	static final String REF = "email-expiry-offer";

	private final ExpiryOfferService offers;

	private final OfferService site;

	private final MailAudience audience;

	private final PaymentService payments;

	private final UserService users;

	private final MailService mail;

	private final MailComposer composer;

	private final NewsletterService newsletter;

	private final MailAutomations automations;

	private final String baseUrl;

	ExpiryOfferMailService(ExpiryOfferService offers, OfferService site, MailAudience audience,
			PaymentService payments, UserService users, MailService mail,
			MailComposer composer, NewsletterService newsletter, MailAutomations automations, AppProperties app) {
		this.offers = offers;
		this.site = site;
		this.audience = audience;
		this.payments = payments;
		this.users = users;
		this.mail = mail;
		this.composer = composer;
		this.newsletter = newsletter;
		this.automations = automations;
		this.baseUrl = app.baseUrl();
	}

	/** @return mails queued by this run */
	@Transactional
	public int run(Instant now) {
		return run(now, mail.providerRoom());
	}

	/** @param providerRoom mails the provider still accepts today ({@link MailService#providerRoom()}) */
	@Transactional
	public int run(Instant now, long providerRoom) {
		LocalTime local = LocalTime.ofInstant(now, ZONE);
		if (local.isBefore(FROM) || local.isAfter(UNTIL) || !automations.isEnabled(MailAutomation.PRO_EXPIRY_OFFER)) {
			return 0;
		}
		long room = Math.min(DAILY_CAP - offers.mailedSince(now.minus(Duration.ofDays(1))),
				mail.bulkQuota(now).remaining());
		room = Math.min(room, providerRoom - PROVIDER_RESERVE);
		if (room <= 0) {
			return 0;
		}
		Optional<Plan> plan = payments.plan(ExpiryOffer.PLAN);
		if (plan.isEmpty() || ExpiryOffer.PRICE_VND >= plan.get().priceVnd()) {
			return 0;
		}
		int sent = 0;
		// A few extra candidates: some opted out or already had a mail today and are skipped.
		for (long userId : offers.mailCandidates(now, (int) room * 4)) {
			if (sent >= room) {
				break;
			}
			Optional<AppUser> user = audience.reaches(userId) ? users.findById(userId) : Optional.empty();
			if (user.isEmpty()) {
				continue;
			}
			Optional<ExpiryOffer> offer = offers.claimMail(userId, now);
			if (offer.isEmpty()) {
				continue;
			}
			if (!mail.enqueueMarketing(userId, KIND, null, now, message(user.get(), offer.get(), plan.get(), now))) {
				offers.releaseMail(userId);
				continue;
			}
			sent++;
		}
		if (sent > 0) {
			log.info("trial-expiry offer mail queued for {} members", sent);
		}
		return sent;
	}

	private com.vinhnq.api.mail.domain.MailMessage message(AppUser user, ExpiryOffer offer, Plan plan, Instant now) {
		MailLocale locale = MailLocale.ofTag(user.locale());
		String cta = baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/me/pro/?plan=" + ExpiryOffer.PLAN + "&ref="
				+ REF;
		// A public price at or below the member's own: advertise that one, and do not call it theirs only.
		CampaignMail body = site.publicOffer(ExpiryOffer.PLAN, user.id(), now)
			.filter(o -> o.priceVnd() <= ExpiryOffer.PRICE_VND)
			.map(o -> {
				String price = thousands(o.priceVnd());
				return new CampaignMail(composer.text("expiryOffer.public.subject", locale, price),
						composer.text("expiryOffer.heading", locale), composer.text("expiryOffer.public.body", locale, price),
						o.code() == null ? cta : cta + "&voucher=" + o.code(),
						composer.text("expiryOffer.public.cta", locale, price),
						new CampaignMail.Offer(o.code(), plan.name(locale.tag()), o.priceVnd(), o.regularVnd(), o.endsAt(),
								o.daysLeft()));
			})
			.orElseGet(() -> new CampaignMail(composer.text("expiryOffer.subject", locale),
					composer.text("expiryOffer.heading", locale), composer.text("expiryOffer.body", locale), cta,
					composer.text("expiryOffer.cta", locale),
					new CampaignMail.Offer(null, plan.name(locale.tag()), ExpiryOffer.PRICE_VND, plan.priceVnd(),
							offer.offerEndsAt(), LaunchOffer.daysLeft(offer.offerEndsAt(), now, ZONE))));
		return composer.campaign(MailKinds.PRO_EXPIRY_OFFER, locale, user.email(), body,
				newsletter.unsubscribePageUrl(user.id(), locale), newsletter.oneClickUrl(user.id()));
	}

	/** 69000 → "69k". */
	private static String thousands(int vnd) {
		return vnd % 1000 == 0 ? vnd / 1000 + "k" : Integer.toString(vnd);
	}

}
