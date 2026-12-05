package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.mail.application.MailComposer;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.domain.DeliveryStats;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.NewPostMail;
import com.vinhnq.api.newsletter.domain.AnnouncedPost;
import com.vinhnq.api.newsletter.domain.Campaign;
import com.vinhnq.api.newsletter.domain.NewsletterException;
import com.vinhnq.api.newsletter.domain.PostAnnouncement;
import com.vinhnq.api.newsletter.domain.PostCopy;
import com.vinhnq.api.newsletter.domain.UnsubscribeToken;
import com.vinhnq.api.newsletter.persistence.CampaignRepository;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.Subscriber;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Announces a new post to everyone who opted in. A campaign is one row per post slug (announced at most once) plus
 * one outbox row per subscriber, written in one transaction; the outbox sends them under the bulk daily cap.
 */
@Service
public class NewsletterService {

	/** marketing_send kind of a new-post mail. */
	static final String KIND = "newsletter";

	private final CampaignRepository campaigns;

	private final UserService users;

	private final MailService mail;

	private final MailComposer composer;

	private final AuditService audit;

	private final NewsletterKey key;

	private final String baseUrl;

	NewsletterService(CampaignRepository campaigns, UserService users, MailService mail, MailComposer composer,
			AuditService audit, NewsletterKey key, AppProperties app) {
		this.campaigns = campaigns;
		this.users = users;
		this.mail = mail;
		this.composer = composer;
		this.audit = audit;
		this.key = key;
		this.baseUrl = app.baseUrl();
	}

	public record Summary(long subscribers, BulkQuota quota, List<AnnouncedPost> announced) {
	}

	@Transactional(readOnly = true)
	public Summary summary() {
		return new Summary(users.countSubscribers(), mail.bulkQuota(), campaigns.announced());
	}

	/** The mail exactly as a subscriber in {@code locale} would get it, addressed to the admin. */
	@Transactional(readOnly = true)
	public MailMessage preview(AppUser actor, PostAnnouncement post, MailLocale locale) {
		return render(new Subscriber(actor.id(), actor.email(), actor.name(), locale.tag()), post);
	}

	/**
	 * @throws NewsletterException {@code already_sent} if this slug has a campaign (also under a concurrent send:
	 * the unique slug decides), {@code no_subscribers} if nobody opted in
	 */
	@Transactional
	public Campaign send(AppUser actor, PostAnnouncement post) {
		List<Subscriber> subscribers = users.subscribers();
		if (subscribers.isEmpty()) {
			throw NewsletterException.noSubscribers();
		}
		PostCopy vi = post.copyFor("vi");
		long campaignId = campaigns.insert(post.slug(), vi.title(), baseUrl + vi.path(), actor.id(), subscribers.size())
			.orElseThrow(() -> NewsletterException.alreadySent(post.slug()));
		int queued = 0;
		for (Subscriber subscriber : subscribers) {
			// Over the monthly marketing cap: this subscriber skips this post.
			if (mail.enqueueMarketing(subscriber.userId(), KIND, campaignId, render(subscriber, post))) {
				queued++;
			}
		}
		if (queued != subscribers.size()) {
			campaigns.setRecipients(campaignId, queued);
		}
		audit.record(actor.id(), "newsletter.send", "post:" + post.slug(), Map.of("campaignId", campaignId,
				"recipients", queued, "overCap", subscribers.size() - queued));
		return new Campaign(campaignId, post.slug(), vi.title(), baseUrl + vi.path(), actor.id(), actor.email(),
				Instant.now(), queued, queued, 0, 0, null);
	}

	@Transactional(readOnly = true)
	public List<Campaign> history() {
		return campaigns.recent(mail.campaignStats(campaigns.recentIds()));
	}

	/** Copies the final counts of campaigns with no pending mail, before the outbox purges their rows. */
	@Transactional
	public int finishCompleted() {
		List<Long> open = campaigns.unfinishedIds();
		Map<Long, DeliveryStats> stats = mail.campaignStats(open);
		int finished = 0;
		for (long id : open) {
			DeliveryStats s = stats.getOrDefault(id, DeliveryStats.NONE);
			if (s.isFinished()) {
				campaigns.finish(id, s);
				finished++;
			}
		}
		return finished;
	}

	/** One-click unsubscribe (no login): the signed token names the user. */
	@Transactional
	public void unsubscribe(String token) {
		setSubscribed(token, false);
	}

	/** Undo of an accidental unsubscribe, from the same page. */
	@Transactional
	public void resubscribe(String token) {
		setSubscribed(token, true);
	}

	/** Footer link: the web page that unsubscribes on open (a POST, so link scanners do not trigger it). */
	public String unsubscribePageUrl(long userId, MailLocale locale) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + "/unsubscribe/?token=" + token(userId);
	}

	/** RFC 8058 target: mail apps POST {@code List-Unsubscribe=One-Click} here. */
	public String oneClickUrl(long userId) {
		return baseUrl + "/api/newsletter/unsubscribe?token=" + token(userId);
	}

	String token(long userId) {
		return URLEncoder.encode(UnsubscribeToken.sign(userId, key.bytes()), StandardCharsets.UTF_8);
	}

	private void setSubscribed(String token, boolean subscribed) {
		OptionalLong userId = UnsubscribeToken.verify(token, key.bytes());
		if (userId.isEmpty() || !users.setNotifyNewPosts(userId.getAsLong(), subscribed)) {
			throw NewsletterException.invalidToken();
		}
		audit.record(userId.getAsLong(), subscribed ? "newsletter.resubscribe" : "newsletter.unsubscribe",
				"user:" + userId.getAsLong(), Map.of("via", "link"));
	}

	private MailMessage render(Subscriber subscriber, PostAnnouncement post) {
		MailLocale locale = MailLocale.ofTag(subscriber.locale());
		PostCopy copy = post.copyFor(locale.tag());
		String cover = post.coverPath() == null ? null : baseUrl + post.coverPath();
		String coverDark = post.coverDarkPath() == null ? null : baseUrl + post.coverDarkPath();
		NewPostMail content = new NewPostMail(copy.title(), copy.description(), baseUrl + copy.path(), cover,
				coverDark);
		return composer.newPost(locale, subscriber.email(), content, unsubscribePageUrl(subscriber.userId(), locale),
				oneClickUrl(subscriber.userId()));
	}

}
