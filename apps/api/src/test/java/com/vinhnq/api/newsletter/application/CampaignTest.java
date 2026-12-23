package com.vinhnq.api.newsletter.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.MarketingCap;
import com.vinhnq.api.newsletter.domain.CampaignAudience;
import com.vinhnq.api.newsletter.domain.CampaignContent;
import com.vinhnq.api.newsletter.domain.CampaignStatus;
import com.vinhnq.api.newsletter.domain.CampaignType;
import com.vinhnq.api.newsletter.domain.MailCampaign;
import com.vinhnq.api.newsletter.domain.NewsletterException;
import com.vinhnq.api.pro.application.OfferService;
import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.ConsentSource;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Email campaigns against real Postgres: who gets them, caps, schedule, cancel, throttling and results. */
class CampaignTest extends IntegrationTestSupport {

	@Autowired
	CampaignService campaigns;

	@Autowired
	OfferService offers;

	@Autowired
	com.vinhnq.api.mail.application.MailProperties mailProperties;

	private AppUser owner;

	private Map<String, Object> promo;

	/**
	 * Opt-out is global state: every test starts with every existing member opted out (so only members a test creates
	 * can receive), an empty queue and a running promo.
	 */
	@BeforeEach
	void isolate() {
		deliverMail();
		owner = existingUser(SystemRole.OWNER);
		jdbc.update("update app_user set marketing_consent_at = null, marketing_opt_out_at = now()");
		promo = jdbc.queryForMap("select active, cap, starts_on, ends_on from pro_promo where id = 1");
		jdbc.update("update pro_promo set active = true, cap = 1000000, starts_on = null, ends_on = current_date + 10 where id = 1");
	}

	@AfterEach
	void restorePromo() {
		jdbc.update("update pro_promo set active = ?, cap = ?, starts_on = ?, ends_on = ? where id = 1",
				promo.get("active"), promo.get("cap"), promo.get("starts_on"), promo.get("ends_on"));
	}

	@Test
	void givenMixedMembers_whenOfferIsSent_thenEveryNonProMemberWhoDidNotOptOutGetsIt_consentedOrNeverAsked() {
		AppUser free = consented("vi");
		AppUser pro = consented("vi");
		jdbc.update("insert into entitlement (user_id, source, starts_at) values (?, 'MANUAL', now() - interval '1 day')",
				pro.id());
		AppUser neverAsked = existingUser();
		AppUser optedOut = consented("vi");
		users.setMarketingConsent(optedOut, false, null);

		// Even an admin asking for "everyone" cannot send an offer to Pro members.
		MailCampaign draft = campaigns.create(owner, CampaignType.OFFER, "Ưu đãi", offer(),
				new CampaignAudience("ALL", false, null));
		assertThat(draft.audience().plan()).isEqualTo("FREE");
		assertThat(campaigns.count(CampaignType.OFFER, draft.audience()).recipients()).isEqualTo(2);

		MailCampaign sent = campaigns.sendNow(owner, draft.id());

		assertThat(sent.status()).isEqualTo(CampaignStatus.SENDING);
		assertThat(sent.recipients()).isEqualTo(2);
		deliverMail();
		FakeMailConfiguration.SentMail mail = lastMailTo(free.email());
		LaunchOffer running = offers.advertised().orElseThrow();
		assertThat(mail.subject()).isEqualTo("Ưu đãi Pro cho bạn");
		assertThat(mail.html()).contains(String.format(java.util.Locale.forLanguageTag("vi-VN"), "%,d ₫", running.priceVnd()))
			.contains("ref=" + MailCampaign.ref(draft.id()))
			.contains("/unsubscribe/?token=");
		assertThat(mail.listUnsubscribe()).startsWith("<http://localhost:3000/api/newsletter/unsubscribe?token=");
		assertThat(lastMailTo(neverAsked.email()).html()).contains("/unsubscribe/?token=");
		for (AppUser other : List.of(pro, optedOut)) {
			assertThat(mailbox.sentTo(other.email())).isEmpty();
		}
		assertThat(auditRows("campaign.send", "campaign:" + draft.id())).isEqualTo(1);
	}

	@Test
	void givenMembersWithOrders_whenAudienceIsUnpaidOrder_thenOnlyThoseWhoLeftARecentOrderUnpaidAreCounted() {
		AppUser expired = consented("vi");
		AppUser cancelled = consented("vi");
		AppUser paidLater = consented("vi");
		AppUser oldOrder = consented("vi");
		consented("vi"); // never ordered
		Instant now = Instant.now();
		order(expired, "EXPIRED", now.minus(Duration.ofDays(2)));
		order(cancelled, "CANCELLED", now.minus(Duration.ofDays(5)));
		order(paidLater, "EXPIRED", now.minus(Duration.ofDays(3)));
		order(paidLater, "CONFIRMED", now.minus(Duration.ofDays(1)));
		order(oldOrder, "EXPIRED", now.minus(Duration.ofDays(CampaignAudience.UNPAID_ORDER_DAYS + 5)));

		MailCampaign draft = campaigns.create(owner, CampaignType.OFFER, "Đơn dở", offer(),
				new CampaignAudience("FREE", false, null, true));

		assertThat(draft.audience().unpaidOrder()).isTrue();
		MailCampaign sent = campaigns.sendNow(owner, draft.id());
		assertThat(sent.recipients()).isEqualTo(2);
		deliverMail();
		assertThat(mailbox.sentTo(expired.email())).isNotEmpty();
		assertThat(mailbox.sentTo(cancelled.email())).isNotEmpty();
		for (AppUser other : List.of(paidLater, oldOrder)) {
			assertThat(mailbox.sentTo(other.email())).isEmpty();
		}
	}

	@Autowired
	tools.jackson.databind.json.JsonMapper jsonMapper;

	@Test
	void givenAudienceSavedBeforeUnpaidOrderExisted_whenRead_thenItLoadsWithUnpaidOrderFalse() {
		CampaignAudience old = jsonMapper.readValue("{\"plan\":\"FREE\",\"triedPro\":true,\"signedUpWithinDays\":null}",
				CampaignAudience.class);

		assertThat(old.unpaidOrder()).isFalse();
		assertThat(old.triedPro()).isTrue();
	}

	private static String orderCode() {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		java.util.concurrent.ThreadLocalRandom random = java.util.concurrent.ThreadLocalRandom.current();
		StringBuilder code = new StringBuilder("SR");
		for (int i = 0; i < 5; i++) {
			code.append(alphabet.charAt(random.nextInt(alphabet.length())));
		}
		return code.toString();
	}

	private void order(AppUser who, String status, Instant createdAt) {
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, created_at,
				    expires_at)
				values (?, ?, 'PRO_3M', 59000, 109000, 3, ?, ?, ?)""",
				orderCode(), who.id(),
				status, java.sql.Timestamp.from(createdAt), java.sql.Timestamp.from(createdAt.plusSeconds(86_400)));
	}

	@Test
	void givenMemberAtTheMonthlyMarketingCap_whenAnnouncementIsSent_thenTheyStillGetIt_andItDoesNotUseTheCap() {
		AppUser fresh = consented("vi");
		AppUser capped = consented("vi");
		jdbc.update("insert into marketing_send (user_id, kind) select ?, 'offer' from generate_series(1, ?)",
				capped.id(), MarketingCap.PER_MONTH);
		MailCampaign draft = campaigns.create(owner, CampaignType.ANNOUNCEMENT, "Ra mắt", announcement(),
				CampaignAudience.EVERYONE);

		MailCampaign.AudienceCount count = campaigns.count(CampaignType.ANNOUNCEMENT, CampaignAudience.EVERYONE);
		assertThat(count.recipients()).isEqualTo(2);
		assertThat(count.overCap()).isZero();
		assertThat(campaigns.sendNow(owner, draft.id()).recipients()).isEqualTo(2);

		deliverMail();
		assertThat(mailbox.sentTo(fresh.email())).hasSize(1);
		assertThat(mailbox.sentTo(capped.email())).hasSize(1);
		// The announcement did not use a slot: the fresh member can still get offers this month, the capped one none.
		MailCampaign.AudienceCount offers = campaigns.count(CampaignType.OFFER, CampaignAudience.EVERYONE);
		assertThat(offers.overCap()).isEqualTo(1);
	}

	@Test
	void givenUnsavedDraft_whenPreviewedAndThenSent_thenTheMemberGetsExactlyThePreviewForTheirAddress() {
		AppUser member = consented("en");
		MailCampaign draft = campaigns.create(owner, CampaignType.ANNOUNCEMENT, "Ra mắt", announcement(),
				CampaignAudience.EVERYONE);
		MailMessage preview = campaigns.preview(member, draft.id(), CampaignType.ANNOUNCEMENT, announcement(),
				MailLocale.EN);

		campaigns.sendNow(owner, draft.id());
		deliverMail();

		FakeMailConfiguration.SentMail mail = lastMailTo(member.email());
		assertThat(mail.subject()).isEqualTo(preview.subject()).isEqualTo("Project dossier is live");
		assertThat(mail.html()).isEqualTo(preview.html());
		assertThat(mail.html()).contains("<strong>review</strong>")
			.contains("http://localhost:3000/en/me/dossier/?ref=" + MailCampaign.ref(draft.id()))
			.doesNotContain("<script>")
			.contains("&lt;script&gt;");
	}

	@Test
	void givenScheduledCampaign_whenTheJobRunsTwice_thenItStartsOnce_andACancelledOneNeverSends() {
		AppUser member = consented("vi");
		MailCampaign once = campaigns.create(owner, CampaignType.ANNOUNCEMENT, "Hẹn giờ", announcement(),
				CampaignAudience.EVERYONE);
		MailCampaign cancelled = campaigns.create(owner, CampaignType.ANNOUNCEMENT, "Huỷ", announcement(),
				CampaignAudience.EVERYONE);
		Instant at = Instant.now().plus(Duration.ofMinutes(5));
		campaigns.schedule(owner, once.id(), at);
		campaigns.schedule(owner, cancelled.id(), at);
		campaigns.cancel(owner, cancelled.id());
		assertThatThrownBy(() -> campaigns.schedule(owner, once.id(), Instant.now().minusSeconds(1)))
			.isInstanceOf(NewsletterException.class);

		assertThat(campaigns.runDue(Instant.now())).isZero();
		assertThat(campaigns.runDue(at.plusSeconds(1))).isEqualTo(1);
		assertThat(campaigns.runDue(at.plusSeconds(61))).isZero();

		assertThat(campaigns.get(once.id()).status()).isEqualTo(CampaignStatus.SENDING);
		assertThat(campaigns.get(cancelled.id()).status()).isEqualTo(CampaignStatus.CANCELLED);
		deliverMail();
		assertThat(mailbox.sentTo(member.email())).hasSize(1);
		assertThat(auditRows("campaign.schedule", "campaign:" + once.id())).isEqualTo(1);
		assertThat(auditRows("campaign.cancel", "campaign:" + cancelled.id())).isEqualTo(1);
	}

	@Test
	void givenBulkCapAlmostUsed_whenACampaignIsSent_thenOnlyWhatFitsGoesOutToday_andCancelDropsTheRest() {
		List<AppUser> members = List.of(consented("vi"), consented("vi"), consented("vi"));
		long filler = campaigns.create(owner, CampaignType.ANNOUNCEMENT, "filler", announcement(),
				CampaignAudience.EVERYONE).id();
		int cap = mailProperties.bulkDailyCap() - mailProperties.studyReserve();
		jdbc.update("update member_mail_day set claimed_at = '2000-01-01'");
		// Campaign mail of other tests counts against the same daily bulk cap.
		jdbc.update("update mail_outbox set sent_at = '2000-01-01' where campaign_id is not null and status = 'SENT'");
		long already = jdbc.queryForObject("""
				select count(*) from mail_outbox where campaign_id is not null and status = 'SENT'
				  and sent_at > now() - interval '24 hours'""", Long.class);
		// Fill the rolling 24-hour bulk window up to one below the cap.
		jdbc.update("""
				insert into mail_outbox (kind, recipient, subject, html_body, text_body, status, sent_at, campaign_id)
				select 'announcement', 'filler' || g || '@bulk.test', 's', 'h', 't', 'SENT', now(), ?
				from generate_series(1, ?) g""", filler, Math.max(0, cap - 1 - already));
		try {
			MailCampaign c = campaigns.create(owner, CampaignType.ANNOUNCEMENT, "Lớn", announcement(),
					CampaignAudience.EVERYONE);
			campaigns.sendNow(owner, c.id());

			deliverMail();
			MailCampaign progress = campaigns.get(c.id());
			assertThat(progress.sent()).isEqualTo(1);
			assertThat(progress.pending()).isEqualTo(members.size() - 1);

			MailCampaign stopped = campaigns.cancel(owner, c.id());
			assertThat(stopped.status()).isEqualTo(CampaignStatus.CANCELLED);
			assertThat(jdbc.queryForObject("select count(*) from mail_outbox where campaign_id = ? and status = 'PENDING'",
					Long.class, c.id())).isZero();
		}
		finally {
			jdbc.update("delete from mail_outbox where campaign_id = ?", filler);
		}
	}

	@Test
	void givenClicksSignupsOptOutsAndOrders_whenReadingResults_thenEachIsAttributedToTheCampaign() {
		AppUser stays = consented("vi");
		AppUser leaves = consented("vi");
		AppUser buyer = consented("vi");
		MailCampaign c = campaigns.sendNow(owner, campaigns.create(owner, CampaignType.ANNOUNCEMENT, "Kết quả",
				announcement(), CampaignAudience.EVERYONE).id());
		String ref = MailCampaign.ref(c.id());
		jdbc.update("insert into landing_daily (day, source, visitors) values (current_date, ?, 3)", ref);
		AppUser newcomer = existingUser();
		jdbc.update("insert into signup_source (user_id, source) values (?, ?)", newcomer.id(), ref);
		users.setMarketingConsent(leaves, false, null);
		jdbc.update("""
				insert into payment_order (code, user_id, plan_code, amount_vnd, regular_vnd, months, status, expires_at,
				                           confirmed_at)
				values (?, ?, 'PRO_3M', 49000, 99000, 3, 'CONFIRMED', now() + interval '1 day', now())""",
				"SR" + randomCode(), buyer.id());

		MailCampaign.Results results = campaigns.results(c.id());

		assertThat(results.clicks()).isEqualTo(3);
		assertThat(results.signups()).isEqualTo(1);
		assertThat(results.unsubscribes()).isEqualTo(1);
		assertThat(results.paidOrders()).isEqualTo(1);
		assertThat(stays.id()).isPositive();
	}

	@Test
	void givenMemberOrReadOnlyAdmin_whenUsingCampaigns_thenMembers403_andReadersMayLookButNotSend() throws Exception {
		mvc.perform(get("/api/admin/email/campaigns").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		long roleId = jdbc.queryForObject("insert into role (key, name, rank) values (?, 'Reader', 40) returning id",
				Long.class, "RC_" + java.util.UUID.randomUUID().toString().substring(0, 6).toUpperCase());
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'users.read')", roleId);
		AppUser reader = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, reader.id());

		mvc.perform(get("/api/admin/email/campaigns?status=all&size=5").with(signedInAs(reader)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.total").isNumber());
		mvc.perform(post("/api/admin/email/campaigns").with(signedInAs(reader))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"type\":\"ANNOUNCEMENT\",\"content\":{\"copies\":{}}}")).andExpect(status().isForbidden());
		mvc.perform(post("/api/admin/email/campaigns").with(signedInAs(owner))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"type\":\"ANNOUNCEMENT\",\"name\":\"Nháp\",\"content\":{\"copies\":{\"vi\":{\"subject\":\"Hi\"}}}}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.status").value("DRAFT"));
	}

	private AppUser consented(String locale) {
		AppUser user = existingUser();
		users.setMarketingConsent(user, true, ConsentSource.PROMPT);
		jdbc.update("update app_user set locale = ? where id = ?", locale, user.id());
		return users.requireById(user.id());
	}

	private static CampaignContent offer() {
		return new CampaignContent(Map.of("vi", new CampaignContent.Copy("Ưu đãi Pro cho bạn",
				"Giá tốt nhất trong năm cho **Pro**.", null)), null, null);
	}

	private static CampaignContent announcement() {
		return new CampaignContent(Map.of(
				"vi", new CampaignContent.Copy("Hồ sơ dự án đã mở", "Thử **review** hồ sơ <script>x</script>.", "Mở hồ sơ"),
				"en", new CampaignContent.Copy("Project dossier is live", "Try the **review** <script>x</script>.",
						"Open it")),
				"/me/dossier/", null);
	}

	private static String randomCode() {
		String alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
		java.util.Random random = new java.util.Random();
		return random.ints(5, 0, alphabet.length()).mapToObj(i -> String.valueOf(alphabet.charAt(i)))
			.collect(Collectors.joining());
	}

}
