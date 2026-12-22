package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.CampaignMail;
import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.mail.domain.NewPostMail;
import com.vinhnq.api.mail.domain.TestSendLimitException;
import com.vinhnq.api.newsletter.domain.CampaignAudience;
import com.vinhnq.api.newsletter.domain.CampaignContent;
import com.vinhnq.api.newsletter.domain.CampaignStatus;
import com.vinhnq.api.newsletter.domain.CampaignType;
import com.vinhnq.api.newsletter.domain.MailCampaign;
import com.vinhnq.api.newsletter.domain.NewsletterException;
import com.vinhnq.api.newsletter.domain.PostAnnouncement;
import com.vinhnq.api.newsletter.domain.PostCopy;
import com.vinhnq.api.newsletter.persistence.MailCampaignRepository;
import com.vinhnq.api.pro.application.OfferService;
import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.Subscriber;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Email campaigns: the new-post newsletter, the Pro offer running now, free-form announcements. A campaign is drafted,
 * optionally scheduled (Vietnam time, {@link CampaignJob} starts it), then started: one outbox row per recipient,
 * queued in one transaction through {@link MailService#enqueueMarketing} (monthly marketing cap per member), sent by the
 * outbox under the bulk daily cap, so a large campaign spreads over days on its own. Recipients are always members who
 * did not opt out (16/12/2026; {@link com.vinhnq.api.newsletter.persistence.MailAudience}); an offer never reaches Pro members.
 * Every create, change, schedule, send and cancel is audit-logged.
 */
@Slf4j
@Service
public class CampaignService {

	/** Test sends per admin in any rolling hour (shared with the automations' "send me a test"). */
	public static final int TEST_SENDS_PER_HOUR = 5;

	static final int DUE_BATCH = 10;

	private final MailCampaignRepository campaigns;

	private final MailService mail;

	private final MailComposer composer;

	private final OfferService offers;

	private final AuditService audit;

	private final UnsubscribeLinks links;

	private final String baseUrl;

	CampaignService(MailCampaignRepository campaigns, MailService mail, MailComposer composer, OfferService offers,
			AuditService audit, UnsubscribeLinks links, AppProperties app) {
		this.campaigns = campaigns;
		this.mail = mail;
		this.composer = composer;
		this.offers = offers;
		this.audit = audit;
		this.links = links;
		this.baseUrl = app.baseUrl();
	}

	@Transactional
	public MailCampaign create(AppUser actor, CampaignType type, String name, CampaignContent content,
			CampaignAudience audience) {
		content.validate();
		CampaignAudience a = audience.forType(type);
		long id = campaigns.insert(type, CampaignStatus.DRAFT, name(name, content, type), content.title(type), content,
				a, actor.id());
		audit.record(actor.id(), "campaign.create", "campaign:" + id, Map.of("type", type.name()));
		return get(id);
	}

	/** Only a draft or a scheduled campaign can change (a scheduled one keeps its time). */
	@Transactional
	public MailCampaign update(AppUser actor, long id, String name, CampaignContent content,
			CampaignAudience audience) {
		MailCampaign current = locked(id);
		if (!current.status().editable()) {
			throw NewsletterException.campaignState(current.status().name());
		}
		content.validate();
		if (current.status() == CampaignStatus.SCHEDULED) {
			content.requireComplete(current.type());
		}
		campaigns.update(id, name(name, content, current.type()), content.title(current.type()), content,
				audience.forType(current.type()));
		audit.record(actor.id(), "campaign.update", "campaign:" + id, Map.of());
		return get(id);
	}

	/** @throws NewsletterException {@code past_schedule}, {@code campaign_state}, {@code no_offer} */
	@Transactional
	public MailCampaign schedule(AppUser actor, long id, Instant at) {
		MailCampaign current = locked(id);
		if (!current.status().editable()) {
			throw NewsletterException.campaignState(current.status().name());
		}
		if (at == null || !at.isAfter(Instant.now())) {
			throw NewsletterException.pastSchedule();
		}
		ready(current);
		campaigns.setStatus(id, CampaignStatus.SCHEDULED, at);
		audit.record(actor.id(), "campaign.schedule", "campaign:" + id, Map.of("at", at.toString()));
		return get(id);
	}

	/** Back to a draft (the schedule is dropped). */
	@Transactional
	public MailCampaign unschedule(AppUser actor, long id) {
		MailCampaign current = locked(id);
		if (current.status() != CampaignStatus.SCHEDULED) {
			throw NewsletterException.campaignState(current.status().name());
		}
		campaigns.setStatus(id, CampaignStatus.DRAFT, null);
		audit.record(actor.id(), "campaign.unschedule", "campaign:" + id, Map.of());
		return get(id);
	}

	/**
	 * Starts now. @throws NewsletterException {@code already_sent} (post announced before), {@code no_offer},
	 * {@code no_subscribers} (empty audience), {@code campaign_state}
	 */
	@Transactional
	public MailCampaign sendNow(AppUser actor, long id) {
		MailCampaign current = locked(id);
		if (!current.status().editable()) {
			throw NewsletterException.campaignState(current.status().name());
		}
		start(current, Instant.now(), actor.id());
		return get(id);
	}

	/**
	 * Stops a campaign. A draft or scheduled one never sends; a sending one keeps what already went out and drops the
	 * mails still waiting.
	 */
	@Transactional
	public MailCampaign cancel(AppUser actor, long id) {
		MailCampaign current = locked(id);
		if (!current.status().cancellable()) {
			throw NewsletterException.campaignState(current.status().name());
		}
		int dropped = 0;
		if (current.status() == CampaignStatus.SENDING) {
			dropped = mail.cancelPending(id);
			DeliveryStats s = mail.campaignStats(List.of(id)).getOrDefault(id, DeliveryStats.NONE);
			campaigns.freeze(id, s.sent(), s.failed());
		}
		campaigns.cancel(id, null);
		audit.record(actor.id(), "campaign.cancel", "campaign:" + id,
				Map.of("from", current.status().name(), "dropped", dropped));
		return get(id);
	}

	/** A new draft with the same content and audience. */
	@Transactional
	public MailCampaign duplicate(AppUser actor, long id) {
		MailCampaign source = get(id);
		String name = (source.name() == null ? source.title() : source.name());
		MailCampaign copy = create(actor, source.type(), (name.length() > 180 ? name.substring(0, 180) : name) + " (bản sao)",
				source.content(), source.audience());
		audit.record(actor.id(), "campaign.duplicate", "campaign:" + copy.id(), Map.of("from", id));
		return copy;
	}

	/** Starts the scheduled campaigns that are due; @return how many started */
	@Transactional
	public int runDue(Instant now) {
		int started = 0;
		for (long id : campaigns.due(now, DUE_BATCH)) {
			MailCampaign current = campaigns.lock(id).orElseThrow();
			if (current.status() != CampaignStatus.SCHEDULED) {
				continue;
			}
			if (start(current, now, null)) {
				started++;
			}
		}
		return started;
	}

	/** Size of an audience now (for the editor, before sending). */
	@Transactional(readOnly = true)
	public MailCampaign.AudienceCount count(CampaignType type, CampaignAudience audience) {
		return campaigns.count(type, audience, MarketingCap.monthStart(Instant.now()), MarketingCap.PER_MONTH);
	}

	/** The mail as {@code actor} would get it in {@code locale}; {@code id} (0 for unsaved) tags the links. */
	@Transactional(readOnly = true)
	public MailMessage preview(AppUser actor, long id, CampaignType type, CampaignContent content, MailLocale locale) {
		content.validate();
		LaunchOffer offer = type == CampaignType.OFFER ? offers.advertised().orElseThrow(NewsletterException::noOffer)
				: null;
		return render(id, type, content, offer, new Subscriber(actor.id(), actor.email(), actor.name(), locale.tag()));
	}

	/** {@link #preview} queued to the admin's own address only, at most {@link #TEST_SENDS_PER_HOUR} an hour. */
	@Transactional
	public MailMessage sendTest(AppUser actor, long id, CampaignType type, CampaignContent content, MailLocale locale) {
		if (mail.isThrottled(actor.email(), MailKinds.ADMIN_TEST, TEST_SENDS_PER_HOUR, Duration.ofHours(1))) {
			throw new TestSendLimitException(TEST_SENDS_PER_HOUR);
		}
		MailMessage sample = preview(actor, id, type, content, locale);
		MailMessage test = new MailMessage(MailKinds.ADMIN_TEST, actor.email(),
				(locale == MailLocale.EN ? "[Test] " : "[Gửi thử] ") + sample.subject(), sample.html(), sample.text());
		mail.enqueue(test);
		audit.record(actor.id(), "mail.test_send", "campaign:" + id, Map.of("type", type.name()));
		return test;
	}

	@Transactional(readOnly = true)
	public MailCampaign get(long id) {
		MailCampaign campaign = campaigns.find(id).orElseThrow(() -> new NotFoundException("No such campaign"));
		return live(List.of(campaign)).getFirst();
	}

	@Transactional(readOnly = true)
	public MailCampaign.Results results(long id) {
		MailCampaign campaign = get(id);
		return campaigns.results(id, campaign.startedAt());
	}

	/** Newest first, live counts for the ones still sending. */
	@Transactional(readOnly = true)
	public MailCampaign.Page page(CampaignType type, CampaignStatus status, int offset, int size) {
		MailCampaign.Page page = campaigns.page(type, status, offset, size);
		return new MailCampaign.Page(live(page.items()), page.total());
	}

	/** Marks SENT the campaigns whose every mail is final, copying the counts before the outbox purges them. */
	@Transactional
	public int finishCompleted() {
		List<Long> open = campaigns.sendingIds();
		Map<Long, DeliveryStats> stats = mail.campaignStats(open);
		int finished = 0;
		for (long id : open) {
			DeliveryStats s = stats.getOrDefault(id, DeliveryStats.NONE);
			if (s.isFinished()) {
				campaigns.finish(id, s.sent(), s.failed());
				finished++;
			}
		}
		return finished;
	}

	/** The new-post mail of {@code post} for one member; links tagged with the campaign's ref when {@code id > 0}. */
	MailMessage renderPost(long userId, String email, MailLocale locale, PostAnnouncement post, long id) {
		PostCopy copy = post.copyFor(locale.tag());
		String cover = post.coverPath() == null ? null : baseUrl + post.coverPath();
		String coverDark = post.coverDarkPath() == null ? null : baseUrl + post.coverDarkPath();
		NewPostMail content = new NewPostMail(copy.title(), copy.description(), tag(baseUrl + copy.path(), id), cover,
				coverDark);
		return composer.newPost(locale, email, content, links.pageUrl(userId, locale), links.oneClickUrl(userId));
	}

	/**
	 * Queues the campaign. A scheduled run ({@code actorId} null) that cannot go out (post already announced, offer
	 * ended, nobody left) is cancelled with a note instead of failing the job; an admin pressing "send now" gets the
	 * error. @return whether it started
	 */
	private boolean start(MailCampaign c, Instant now, Long actorId) {
		boolean manual = actorId != null;
		try {
			c.content().requireComplete(c.type());
		}
		catch (InvalidInputException e) {
			if (manual) {
				throw e;
			}
			return stop(c, "incomplete");
		}
		LaunchOffer offer = null;
		if (c.type() == CampaignType.OFFER) {
			offer = offers.advertised().orElse(null);
			if (offer == null) {
				if (manual) {
					throw NewsletterException.noOffer();
				}
				return stop(c, "offer_ended");
			}
		}
		List<Subscriber> recipients = campaigns.audience(c.type(), c.audience());
		if (recipients.isEmpty()) {
			if (manual) {
				throw NewsletterException.noSubscribers();
			}
			return stop(c, "no_recipients");
		}
		if (c.type() == CampaignType.POST) {
			PostAnnouncement post = c.content().post();
			if (!campaigns.claimPost(c.id(), post.slug(), baseUrl + post.copyFor("vi").path())) {
				if (manual) {
					throw NewsletterException.alreadySent(post.slug());
				}
				return stop(c, "already_sent");
			}
		}
		int queued = 0;
		for (Subscriber s : recipients) {
			// Over the monthly marketing cap: this member skips this campaign.
			if (mail.enqueueMarketing(s.userId(), c.type().capKind(), c.id(), now,
					render(c.id(), c.type(), c.content(), offer, s))) {
				queued++;
			}
		}
		campaigns.markSending(c.id(), c.content().title(c.type()), queued, now);
		Map<String, Object> detail = new HashMap<>();
		detail.put("campaignId", c.id());
		detail.put("recipients", queued);
		detail.put("overCap", recipients.size() - queued);
		detail.put("scheduled", !manual);
		if (c.type() == CampaignType.POST) {
			audit.record(actorId, "newsletter.send", "post:" + c.content().post().slug(), detail);
		}
		else {
			audit.record(actorId, "campaign.send", "campaign:" + c.id(), detail);
		}
		log.info("campaign {} ({}) queued for {} members", c.id(), c.type(), queued);
		return true;
	}

	private boolean stop(MailCampaign c, String note) {
		campaigns.cancel(c.id(), note);
		audit.record(null, "campaign.cancel", "campaign:" + c.id(), Map.of("from", c.status().name(), "note", note));
		log.warn("scheduled campaign {} not sent: {}", c.id(), note);
		return false;
	}

	private MailMessage render(long id, CampaignType type, CampaignContent content, LaunchOffer offer, Subscriber s) {
		MailLocale locale = MailLocale.ofTag(s.locale());
		if (type == CampaignType.POST) {
			return renderPost(s.userId(), s.email(), locale, content.post(), id);
		}
		CampaignContent.Copy copy = content.copyFor(locale.tag());
		CampaignContent.Copy vi = content.copies().get("vi");
		String body = copy.body() == null ? "" : copy.body();
		CampaignMail mailContent;
		if (type == CampaignType.OFFER) {
			String path = "/me/pro/?" + (offer.code() == null ? "" : "voucher=" + offer.code() + "&") + "ref="
					+ MailCampaign.ref(id);
			String plan = offer.lifetime() ? composer.text("campaign.offer.plan.lifetime", locale)
					: offer.days() > 0 ? composer.text("campaign.offer.plan.days", locale, offer.days())
							: composer.text("campaign.offer.plan.months", locale, offer.months());
			mailContent = new CampaignMail(copy.subject(), null, body, localized(locale, path),
					composer.text("campaign.offer.cta", locale), new CampaignMail.Offer(offer.code(), plan,
							offer.priceVnd(), offer.regularVnd(), offer.endsAt(), offer.daysLeft()));
		}
		else {
			String label = copy.ctaLabel() == null || copy.ctaLabel().isBlank() ? (vi == null ? null : vi.ctaLabel())
					: copy.ctaLabel();
			String url = content.ctaPath() == null ? null : tag(localized(locale, content.ctaPath()), id);
			mailContent = new CampaignMail(copy.subject(), null, body, url, label, null);
		}
		return composer.campaign(type.mailKind(), locale, s.email(), mailContent, links.pageUrl(s.userId(), locale),
				links.oneClickUrl(s.userId()));
	}

	/** Absolute URL of a site path in the member's language ({@code /en} prefix for English). */
	private String localized(MailLocale locale, String path) {
		boolean english = locale == MailLocale.EN && !path.startsWith("/en/") && !path.equals("/en");
		return baseUrl + (english ? "/en" : "") + path;
	}

	/** Adds {@code ref=email-c<id>} so visits show up in the acquisition stats under this campaign. */
	private static String tag(String url, long id) {
		if (id <= 0) {
			return url;
		}
		return url + (url.contains("?") ? "&" : "?") + "ref=" + MailCampaign.ref(id);
	}

	private MailCampaign locked(long id) {
		return campaigns.lock(id).orElseThrow(() -> new NotFoundException("No such campaign"));
	}

	private void ready(MailCampaign c) {
		c.content().requireComplete(c.type());
		if (c.type() == CampaignType.OFFER && offers.advertised().isEmpty()) {
			throw NewsletterException.noOffer();
		}
		if (c.type() == CampaignType.POST && campaigns.isAnnounced(c.content().post().slug())) {
			throw NewsletterException.alreadySent(c.content().post().slug());
		}
	}

	private List<MailCampaign> live(List<MailCampaign> items) {
		List<Long> sending = items.stream().filter(c -> c.status() == CampaignStatus.SENDING).map(MailCampaign::id).toList();
		if (sending.isEmpty()) {
			return items;
		}
		Map<Long, DeliveryStats> stats = mail.campaignStats(sending);
		return items.stream().map(c -> {
			if (c.status() != CampaignStatus.SENDING) {
				return c;
			}
			DeliveryStats s = stats.getOrDefault(c.id(), DeliveryStats.NONE);
			return c.withStats(s.pending(), s.sent(), s.failed());
		}).toList();
	}

	private static String name(String name, CampaignContent content, CampaignType type) {
		String value = name == null || name.isBlank() ? content.title(type) : name.strip();
		if (value.isBlank()) {
			value = type.name().charAt(0) + type.name().substring(1).toLowerCase(java.util.Locale.ROOT);
		}
		return value.length() > 200 ? value.substring(0, 200) : value;
	}

}
