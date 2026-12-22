package com.vinhnq.api.newsletter.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.BulkQuota;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.newsletter.domain.AnnouncedPost;
import com.vinhnq.api.newsletter.domain.CampaignType;
import com.vinhnq.api.newsletter.domain.MailCampaign;
import com.vinhnq.api.newsletter.domain.NewsletterException;
import com.vinhnq.api.newsletter.domain.PostAnnouncement;
import com.vinhnq.api.newsletter.persistence.MailCampaignRepository;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The new-post newsletter (now the POST type of {@link CampaignService}) and the one-click unsubscribe every
 * study or marketing mail carries.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class NewsletterService {

	private final CampaignService campaigns;

	private final MailCampaignRepository repository;

	private final UserService users;

	private final MailService mail;

	private final AuditService audit;

	private final UnsubscribeLinks links;

	public record Summary(long subscribers, BulkQuota quota, List<AnnouncedPost> announced) {
	}

	@Transactional(readOnly = true)
	public Summary summary() {
		return new Summary(users.countSubscribers(), mail.bulkQuota(Instant.now()), repository.announced());
	}

	/** The mail exactly as a subscriber in {@code locale} would get it, addressed to the admin. */
	@Transactional(readOnly = true)
	public MailMessage preview(AppUser actor, PostAnnouncement post, MailLocale locale) {
		return campaigns.renderPost(actor.id(), actor.email(), locale, post, 0);
	}

	/**
	 * Announces a post now: a POST campaign started at once.
	 *
	 * @throws NewsletterException {@code already_sent} if this slug has a campaign (also under a concurrent send:
	 * the unique slug decides), {@code no_subscribers} if nobody opted in
	 */
	@Transactional
	public MailCampaign send(AppUser actor, PostAnnouncement post) {
		if (repository.isAnnounced(post.slug())) {
			throw NewsletterException.alreadySent(post.slug());
		}
		MailCampaign draft = campaigns.create(actor, CampaignType.POST, post.copyFor("vi").title(),
				new com.vinhnq.api.newsletter.domain.CampaignContent(Map.of(), null, post),
				com.vinhnq.api.newsletter.domain.CampaignAudience.EVERYONE);
		return campaigns.sendNow(actor, draft.id());
	}

	/** Newsletter (POST) campaigns, newest first. */
	@Transactional(readOnly = true)
	public MailCampaign.Page history(int offset, int size) {
		return campaigns.page(CampaignType.POST, null, offset, size);
	}

	/** Copies the final counts of campaigns with no pending mail, before the outbox purges their rows. */
	@Transactional
	public int finishCompleted() {
		return campaigns.finishCompleted();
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
		return links.pageUrl(userId, locale);
	}

	/** RFC 8058 target: mail apps POST {@code List-Unsubscribe=One-Click} here. */
	public String oneClickUrl(long userId) {
		return links.oneClickUrl(userId);
	}

	String token(long userId) {
		return links.token(userId);
	}

	private void setSubscribed(String token, boolean subscribed) {
		OptionalLong userId = links.verify(token);
		if (userId.isEmpty() || !users.setNotifyNewPosts(userId.getAsLong(), subscribed)) {
			throw NewsletterException.invalidToken();
		}
		audit.record(userId.getAsLong(), subscribed ? "newsletter.resubscribe" : "newsletter.unsubscribe",
				"user:" + userId.getAsLong(), Map.of("via", "link"));
	}

}
