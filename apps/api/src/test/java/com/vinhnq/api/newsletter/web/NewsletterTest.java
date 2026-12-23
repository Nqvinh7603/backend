package com.vinhnq.api.newsletter.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration.SentMail;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.application.MailService;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.newsletter.application.NewsletterService;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

/** Opt-in, one-click unsubscribe, send idempotency, permission and the bulk daily cap, against real Postgres. */
class NewsletterTest extends IntegrationTestSupport {

	private static final Pattern TOKEN = Pattern.compile("/unsubscribe/\\?token=(v1\\.[0-9]+\\.[A-Za-z0-9_-]{43})");

	@Autowired
	NewsletterService newsletter;

	@Autowired
	MailService mail;

	@Autowired
	TransactionTemplate tx;

	/** Subscribers are global state: every test starts with nobody opted in and an empty queue. */
	@BeforeEach
	void nobodySubscribed() {
		deliverMail();
		jdbc.update("update app_user set notify_new_posts = false");
	}

	@Test
	void givenOptedInUsers_whenAdminSends_thenOneLocalizedMailEachWithOneClickHeadersAndCampaignCounts()
			throws Exception {
		AppUser vi = subscriber("vi");
		AppUser en = subscriber("en");
		AppUser notOptedIn = existingUser();
		String slug = uniqueSlug();

		send(existingUser(SystemRole.ADMIN), slug).andExpect(status().isCreated())
			.andExpect(jsonPath("$.slug").value(slug))
			.andExpect(jsonPath("$.recipients").value(2))
			.andExpect(jsonPath("$.queued").value(2));

		SentMail viMail = lastMailTo(vi.email());
		assertThat(viMail.subject()).isEqualTo("Bài mới: Tiêu đề " + slug);
		assertThat(viMail.html()).contains("<html lang=\"vi\"")
			.contains("http://localhost:3000/posts/" + slug + "/")
			.contains("http://localhost:3000/email/covers/kafka.jpg")
			.contains("http://localhost:3000/unsubscribe/?token=v1." + vi.id() + ".");
		assertThat(viMail.listUnsubscribe()).startsWith("<http://localhost:3000/api/newsletter/unsubscribe?token=v1.");
		assertThat(viMail.listUnsubscribePost()).isEqualTo("List-Unsubscribe=One-Click");
		SentMail enMail = lastMailTo(en.email());
		assertThat(enMail.subject()).isEqualTo("New post: Title " + slug);
		assertThat(enMail.html()).contains("<html lang=\"en\"").contains("/en/posts/" + slug + "/")
			.contains("/en/unsubscribe/?token=");
		assertThat(mailbox.sentTo(notOptedIn.email())).isEmpty();

		newsletter.finishCompleted();
		mvc.perform(get("/api/admin/newsletter/campaigns").with(signedInAs(existingUser(SystemRole.OWNER))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").isNumber())
			.andExpect(jsonPath("$.items[0].slug").value(slug))
			.andExpect(jsonPath("$.items[0].sent").value(2))
			.andExpect(jsonPath("$.items[0].failed").value(0))
			.andExpect(jsonPath("$.items[0].queued").value(0))
			.andExpect(jsonPath("$.items[0].finishedAt").isNotEmpty());
		assertThat(auditRows("newsletter.send", "post:" + slug)).isEqualTo(1);
	}

	@Test
	void givenSubscriberAtTheMonthlyMarketingCap_whenAdminSends_thenTheySkipThisPostAndTheCampaignCountsTheRest()
			throws Exception {
		AppUser capped = subscriber("vi");
		String earlier = "insert into marketing_send (user_id, kind) select ?, 'newsletter' from generate_series(1, ?)";
		jdbc.update(earlier, capped.id(), MarketingCap.PER_MONTH);
		AppUser oneLeft = subscriber("vi");
		jdbc.update(earlier, oneLeft.id(), MarketingCap.PER_MONTH - 1);
		String slug = uniqueSlug();

		send(existingUser(SystemRole.ADMIN), slug).andExpect(status().isCreated())
			.andExpect(jsonPath("$.recipients").value(1));

		assertThat(outboxRows(slug)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select recipients from mail_campaign where post_slug = ?", Integer.class,
				slug)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ?", Integer.class,
				oneLeft.id())).isEqualTo(MarketingCap.PER_MONTH);
		send(existingUser(SystemRole.ADMIN), uniqueSlug()).andExpect(status().isCreated())
			.andExpect(jsonPath("$.recipients").value(0));
	}

	@Test
	void givenPostAlreadyAnnounced_whenSendingAgain_then409AlreadySentAndNoSecondMail() throws Exception {
		AppUser reader = subscriber("vi");
		AppUser admin = existingUser(SystemRole.ADMIN);
		String slug = uniqueSlug();

		send(admin, slug).andExpect(status().isCreated());
		send(admin, slug).andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("already_sent"));

		deliverMail();
		assertThat(mailbox.sentTo(reader.email())).hasSize(1);
		assertThat(outboxRows(slug)).isEqualTo(1);
		mvc.perform(get("/api/admin/newsletter/summary").with(signedInAs(admin)))
			.andExpect(jsonPath("$.subscribers").value(1))
			.andExpect(jsonPath("$.dailyCap").value(400))
			.andExpect(jsonPath("$.announced[?(@.slug == '" + slug + "')]").exists());
	}

	@Test
	void givenNobodyOptedIn_whenSending_then409NoSubscribersAndPostStaysUnannounced() throws Exception {
		String slug = uniqueSlug();

		send(existingUser(SystemRole.ADMIN), slug).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("no_subscribers"));

		assertThat(jdbc.queryForObject("select count(*) from mail_campaign where post_slug = ?", Integer.class,
				slug)).isZero();
	}

	@Test
	void givenUnverifiedPasswordAccountOrDisabledUser_whenSending_thenTheyAreNotRecipients() throws Exception {
		AppUser reader = subscriber("vi");
		AppUser disabled = subscriber("vi");
		jdbc.update("update app_user set status = 'DISABLED' where id = ?", disabled.id());
		String unverified = uniqueEmail();
		mvc.perform(post("/api/auth/register").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + unverified
					+ "\",\"password\":\"correct horse battery\",\"name\":\"N\",\"notifyNewPosts\":true}"))
			.andExpect(status().isAccepted());
		assertThat(jdbc.queryForObject("select notify_new_posts from app_user where email = ?", Boolean.class,
				unverified)).isTrue();

		send(existingUser(SystemRole.ADMIN), uniqueSlug()).andExpect(jsonPath("$.recipients").value(1));

		deliverMail();
		assertThat(mailbox.sentTo(reader.email())).hasSize(1);
		assertThat(mailbox.sentTo(disabled.email())).isEmpty();
		assertThat(mailbox.sentTo(unverified).stream().map(SentMail::subject)).noneMatch(s -> s.startsWith("Bài mới"));
	}

	@Test
	void givenNoNewsletterPermission_whenCallingAdminEndpoints_then403AndCustomRoleWithItIsAllowed()
			throws Exception {
		subscriber("vi");
		for (AppUser user : List.of(existingUser(), existingUser(SystemRole.EDITOR))) {
			mvc.perform(get("/api/admin/newsletter/summary").with(signedInAs(user))).andExpect(status().isForbidden());
			mvc.perform(get("/api/admin/newsletter/campaigns").with(signedInAs(user)))
				.andExpect(status().isForbidden());
			postJson(user, "/api/admin/newsletter/preview", body(uniqueSlug())).andExpect(status().isForbidden());
			send(user, uniqueSlug()).andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/admin/newsletter/summary")).andExpect(status().isUnauthorized());

		long roleId = jdbc.queryForObject("""
				insert into role (key, name, rank) values (?, 'Newsletter', 40) returning id""", Long.class,
				"NL_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'newsletter.send')", roleId);
		AppUser sender = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, sender.id());
		mvc.perform(get("/api/admin/newsletter/summary").with(signedInAs(sender))).andExpect(status().isOk());
		mvc.perform(get("/api/me").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(jsonPath("$.permissions[?(@ == 'newsletter.send')]").exists());
	}

	@Test
	void givenAdmin_whenPreviewing_thenRenderedForThemInRequestedLanguageAndNothingQueued() throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		String slug = uniqueSlug();

		postJson(admin, "/api/admin/newsletter/preview?locale=en", body(slug)).andExpect(status().isOk())
			.andExpect(jsonPath("$.subject").value("New post: Title " + slug))
			.andExpect(jsonPath("$.html").value(org.hamcrest.Matchers.containsString("<html lang=\"en\"")))
			.andExpect(jsonPath("$.text").value(org.hamcrest.Matchers.containsString("/en/posts/" + slug + "/")));
		assertThat(outboxRows(slug)).isZero();

		postJson(admin, "/api/admin/newsletter/preview",
				body(slug).replace("\"/posts/" + slug + "/\"", "\"https://evil.example/x\""))
			.andExpect(status().isBadRequest());
		postJson(admin, "/api/admin/newsletter/preview",
				body(slug).replace("/email/covers/kafka.jpg", "/covers/kafka.webp"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenMailLink_whenPostingUnsubscribeWithoutSessionOrCsrf_thenOptedOutAndResubscribeUndoes()
			throws Exception {
		AppUser reader = subscriber("vi");
		send(existingUser(SystemRole.ADMIN), uniqueSlug()).andExpect(status().isCreated());
		String token = tokenOf(lastMailTo(reader.email()));

		mvc.perform(post("/api/newsletter/unsubscribe").param("token", token)
			.contentType(MediaType.APPLICATION_FORM_URLENCODED)
			.content("List-Unsubscribe=One-Click")).andExpect(status().isNoContent());
		assertThat(notify(reader)).isFalse();
		assertThat(auditRows("newsletter.unsubscribe", "user:" + reader.id())).isEqualTo(1);

		mvc.perform(post("/api/newsletter/resubscribe").param("token", token)).andExpect(status().isNoContent());
		assertThat(notify(reader)).isTrue();

		mvc.perform(get("/api/newsletter/unsubscribe").param("token", token))
			.andExpect(status().isFound())
			.andExpect(header().string("Location", "http://localhost:3000/unsubscribe/?token=" + token));
		assertThat(notify(reader)).isTrue();
	}

	@Test
	void givenTamperedOrForeignToken_whenUnsubscribing_then400InvalidTokenAndNobodyChanges() throws Exception {
		AppUser reader = subscriber("vi");
		AppUser other = subscriber("vi");
		send(existingUser(SystemRole.ADMIN), uniqueSlug()).andExpect(status().isCreated());
		String token = tokenOf(lastMailTo(reader.email()));
		String signature = token.substring(token.lastIndexOf('.') + 1);

		for (String bad : List.of("v1." + other.id() + "." + signature, token.substring(0, token.length() - 1) + (token.endsWith("A") ? "B" : "A"),
				"garbage", "")) {
			mvc.perform(post("/api/newsletter/unsubscribe").param("token", bad))
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.error").value("invalid_token"));
		}
		assertThat(notify(reader)).isTrue();
		assertThat(notify(other)).isTrue();
	}

	@Test
	void givenSignedInUser_whenUpdatingPreferences_thenMeReflectsThem() throws Exception {
		AppUser user = existingUser();
		mvc.perform(get("/api/me").with(signedInAs(user)))
			.andExpect(jsonPath("$.notifyNewPosts").value(false))
			.andExpect(jsonPath("$.locale").value("vi"));

		mvc.perform(put("/api/me/preferences").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"notifyNewPosts\":true,\"locale\":\"en\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.notifyNewPosts").value(true))
			.andExpect(jsonPath("$.locale").value("en"));
		mvc.perform(put("/api/me/preferences").with(signedInAs(user))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"notifyNewPosts\":true,\"locale\":\"fr\"}")).andExpect(status().isBadRequest());
		mvc.perform(put("/api/me/preferences").with(signedInAs(user))
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"notifyNewPosts\":false}")).andExpect(status().isForbidden());

		mvc.perform(get("/api/me").with(signedInAs(user))).andExpect(jsonPath("$.notifyNewPosts").value(true))
			.andExpect(jsonPath("$.locale").value("en"));
	}

	@Test
	void givenDailyCapAlmostReached_whenCampaignIsLarger_thenRestWaitsWithoutFailingAndTransactionalMailStillGoes()
			throws Exception {
		List<AppUser> readers = List.of(subscriber("vi"), subscriber("vi"), subscriber("vi"), subscriber("vi"),
				subscriber("vi"));
		long filler = fillBulkQuotaLeaving(2);
		String slug = uniqueSlug();
		send(existingUser(SystemRole.ADMIN), slug).andExpect(status().isCreated());
		String urgent = uniqueEmail();
		tx.executeWithoutResult(s -> mail.enqueue(new MailMessage("test", urgent, "Reset", "<b>x</b>", "x")));

		deliverMail();

		assertThat(readers.stream().filter(r -> !mailbox.sentTo(r.email()).isEmpty())).hasSize(2);
		assertThat(mailbox.sentTo(urgent)).hasSize(1);
		assertThat(jdbc.queryForList("""
				select o.status from mail_outbox o join mail_campaign c on c.id = o.campaign_id
				where c.post_slug = ? and o.status <> 'SENT'""", String.class, slug)).containsOnly("PENDING")
			.hasSize(3);
		assertThat(jdbc.queryForObject("""
				select max(o.attempts) from mail_outbox o join mail_campaign c on c.id = o.campaign_id
				where c.post_slug = ? and o.status = 'PENDING'""", Integer.class, slug)).isZero();
		mvc.perform(get("/api/admin/newsletter/summary").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(jsonPath("$.remainingToday").value(0));

		// A day later the earlier sends leave the rolling window and the campaign finishes.
		jdbc.update("update mail_outbox set sent_at = sent_at - interval '25 hours' where campaign_id = ?", filler);
		deliverMail();

		assertThat(readers).allSatisfy(r -> assertThat(mailbox.sentTo(r.email())).hasSize(1));
		assertThat(newsletter.finishCompleted()).isGreaterThanOrEqualTo(1);
	}

	/** Pretends {@code cap - left} bulk mails went out in the last hour; returns the filler campaign id. */
	private long fillBulkQuotaLeaving(int left) {
		jdbc.update("update member_mail_day set claimed_at = '2000-01-01'");
		com.vinhnq.api.mail.domain.BulkQuota quota = mail.bulkQuota(java.time.Instant.now());
		Long sent = jdbc.queryForObject("""
				select count(*) from mail_outbox
				where campaign_id is not null and status = 'SENT' and sent_at > now() - interval '24 hours'""",
				Long.class);
		long campaignId = jdbc.queryForObject("""
				insert into mail_campaign (post_slug, title, post_url, recipients)
				values (?, 'filler', 'http://localhost:3000/', 0) returning id""", Long.class, uniqueSlug());
		jdbc.update("""
				insert into mail_outbox (kind, recipient, subject, html_body, text_body, status, sent_at, campaign_id)
				select 'new_post', 'filler@example.com', 's', 'h', 't', 'SENT', now() - interval '1 hour', ?
				from generate_series(1, ?)""", campaignId, quota.dailyCap() - quota.studyReserve() - sent - left);
		jdbc.update("update mail_campaign set finished_at = now(), sent_count = 0, failed_count = 0 where id = ?",
				campaignId);
		return campaignId;
	}

	private AppUser subscriber(String locale) {
		AppUser user = existingUser();
		jdbc.update("update app_user set notify_new_posts = true, marketing_consent_at = now(), marketing_opt_out_at = null, "
				+ "locale = ? where id = ?", locale, user.id());
		return users.requireById(user.id());
	}

	private boolean notify(AppUser user) {
		return Boolean.TRUE.equals(
				jdbc.queryForObject("select notify_new_posts from app_user where id = ?", Boolean.class, user.id()));
	}

	private int outboxRows(String slug) {
		Integer count = jdbc.queryForObject("""
				select count(*) from mail_outbox o join mail_campaign c on c.id = o.campaign_id
				where c.post_slug = ?""", Integer.class, slug);
		return count == null ? 0 : count;
	}

	private ResultActions send(AppUser actor, String slug) throws Exception {
		return postJson(actor, "/api/admin/newsletter/send", body(slug));
	}

	private ResultActions postJson(AppUser actor, String path, String json) throws Exception {
		return mvc.perform(post(path).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private static String body(String slug) {
		return """
				{"slug":"%1$s","coverPath":"/email/covers/kafka.jpg","coverDarkPath":"/email/covers/kafka-dark.jpg",
				 "copies":{"vi":{"title":"Tiêu đề %1$s","description":"Mô tả","path":"/posts/%1$s/"},
				           "en":{"title":"Title %1$s","description":"Description","path":"/en/posts/%1$s/"}}}
				""".formatted(slug);
	}

	private static String uniqueSlug() {
		return "post-" + UUID.randomUUID().toString().substring(0, 8);
	}

	private static String tokenOf(SentMail mail) {
		Matcher m = TOKEN.matcher(mail.html());
		assertThat(m.find()).as("unsubscribe link in mail").isTrue();
		return m.group(1);
	}

}
