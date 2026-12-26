package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.admin.application.AdminEmailService;
import com.vinhnq.api.admin.domain.EmailOverview;
import com.vinhnq.api.admin.domain.MailLog;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** The admin Email screen: quota by Vietnam day and month, switches, test sends, the send log and who may do what. */
class AdminEmailTest extends IntegrationTestSupport {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	@Autowired
	AdminEmailService email;

	@Test
	void givenSentMailsAroundVietnamMidnightAndMonthStart_whenQuota_thenCountedPerVietnamDayAndMonthAndByKind() {
		// A day far in the future, so rows of other tests never fall in it.
		String tag = "@q" + UUID.randomUUID().toString().substring(0, 8) + ".test";
		try {
			sent("welcome", "t1" + tag, "SENT", vn(2031, 3, 15, 0, 0)); // today, first minute (VN)
			sent("reengage", "m1" + tag, "SENT", vn(2031, 3, 15, 9, 0)); // today, marketing
			sent("welcome", "t2" + tag, "SENT", vn(2031, 3, 14, 23, 59)); // yesterday (VN), still this month
			sent("new_post", "m2" + tag, "SENT", vn(2031, 3, 1, 0, 0)); // first minute of the month, marketing
			sent("welcome", "t3" + tag, "SENT", vn(2031, 2, 28, 23, 59)); // last month
			sent("welcome", "t4" + tag, "FAILED", vn(2031, 3, 15, 8, 0)); // failed: not sent

			EmailOverview.Quota quota = email.quota(vn(2031, 3, 15, 10, 0).toInstant(java.time.ZoneOffset.ofHours(7)));

			assertThat(quota.today()).isEqualTo(new EmailOverview.Usage(1, 1));
			assertThat(quota.month()).isEqualTo(new EmailOverview.Usage(2, 2));
			assertThat(quota.dailyLimit()).isEqualTo(100_000); // application-test.yml
			assertThat(quota.monthlyLimit()).isEqualTo(3000);
		}
		finally {
			jdbc.update("delete from mail_outbox where recipient like ?", "%" + tag);
		}
	}

	@Test
	void givenConsentsFromSeveralPlacements_whenOverview_thenRateAndSourcesFor7And30DaysAndAllTime() {
		java.time.Instant now = java.time.Instant.now();
		EmailOverview.Audience before = email.overview(now).audience();
		AppUser week = existingUser();
		AppUser month = existingUser();
		AppUser old = existingUser();
		AppUser disabled = existingUser();
		existingUser(); // never answered: active, not consented
		consentAt(week, "level_test", now.minus(java.time.Duration.ofDays(2)));
		consentAt(month, "otto", now.minus(java.time.Duration.ofDays(20)));
		consentAt(old, "daily", now.minus(java.time.Duration.ofDays(40)));
		consentAt(disabled, "ai_grade", now.minus(java.time.Duration.ofDays(1)));
		jdbc.update("update app_user set status = 'DISABLED' where id = ?", disabled.id());

		EmailOverview.Audience after = email.overview(now).audience();

		// Given four consents (one by a disabled account) and one member who never answered,
		// Then all four count as consented, the active base grows by four, the rate counts only active members.
		assertThat(after.consented() - before.consented()).isEqualTo(4);
		assertThat(after.active() - before.active()).isEqualTo(4);
		long activeConsented = jdbc.queryForObject(
				"select count(*) from app_user where status = 'ACTIVE' and marketing_consent_at is not null", Long.class);
		assertThat(after.consentRate()).isEqualTo((double) activeConsented / after.active());
		assertThat(delta(before.sources7d(), after.sources7d(), "level_test")).isEqualTo(1);
		assertThat(delta(before.sources7d(), after.sources7d(), "ai_grade")).isEqualTo(1);
		assertThat(delta(before.sources7d(), after.sources7d(), "otto")).isZero();
		assertThat(delta(before.sources30d(), after.sources30d(), "otto")).isEqualTo(1);
		assertThat(delta(before.sources30d(), after.sources30d(), "daily")).isZero();
		assertThat(delta(before.sources(), after.sources(), "daily")).isEqualTo(1);
	}

	private void consentAt(AppUser user, String source, java.time.Instant at) {
		jdbc.update("update app_user set marketing_consent_at = ?, marketing_consent_source = ? where id = ?",
				Timestamp.from(at), source, user.id());
	}

	private static long delta(java.util.List<EmailOverview.SourceCount> before,
			java.util.List<EmailOverview.SourceCount> after, String source) {
		return count(after, source) - count(before, source);
	}

	private static long count(java.util.List<EmailOverview.SourceCount> sources, String source) {
		return sources.stream().filter(s -> s.source().equals(source)).mapToLong(EmailOverview.SourceCount::count).sum();
	}

	@Test
	void givenSignInMail_whenSwitchedOff_then409_andAToggleableOneIsSavedAndAuditedOnlyWhenItChanges()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		toggle(owner, "auth", false).andExpect(status().isConflict());
		toggle(owner, "account_deleted", false).andExpect(status().isConflict());
		toggle(owner, "campaigns", false).andExpect(status().isConflict());
		toggle(owner, "nope", false).andExpect(status().isNotFound());

		int before = auditRows("mail.automation.change", "mail_automation:contribution_accepted");
		try {
			toggle(owner, "contribution_accepted", false).andExpect(status().isOk())
				.andExpect(jsonPath("$.enabled").value(false));
			toggle(owner, "contribution_accepted", false).andExpect(status().isOk());
			mvc.perform(get("/api/admin/email").with(signedInAs(owner)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.automations[?(@.key == 'contribution_accepted')].enabled").value(false))
				.andExpect(jsonPath("$.automations[?(@.key == 'auth')].enabled").value(true))
				.andExpect(jsonPath("$.automations[?(@.key == 'auth')].mode").value("REQUIRED"));
			assertThat(auditRows("mail.automation.change", "mail_automation:contribution_accepted"))
				.isEqualTo(before + 1);
		}
		finally {
			toggle(owner, "contribution_accepted", true).andExpect(status().isOk());
		}
		assertThat(auditRows("mail.automation.change", "mail_automation:contribution_accepted")).isEqualTo(before + 2);
	}

	@Test
	void givenAdmin_whenSendingTests_thenOnlyToTheirOwnAddress_andTheSixthWithinAnHourIs429() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String victim = uniqueEmail();
		for (int i = 0; i < AdminEmailService.TEST_SENDS_PER_HOUR; i++) {
			mvc.perform(post("/api/admin/email/automations/review_reminder/test?locale=en&to=" + victim)
				.with(signedInAs(owner))
				.with(xsrf())).andExpect(status().isAccepted()).andExpect(jsonPath("$.to").value(owner.email()));
		}
		mvc.perform(post("/api/admin/email/automations/welcome/test").with(signedInAs(owner)).with(xsrf()))
			.andExpect(status().isTooManyRequests())
			.andExpect(jsonPath("$.error").value("test_send_limit"));

		assertThat(jdbc.queryForObject("select count(*) from mail_outbox where recipient = ?", Integer.class, victim))
			.isZero();
		assertThat(jdbc.queryForObject(
				"select count(*) from mail_outbox where recipient = ? and kind = 'admin_test' and subject like '[Test] %'",
				Integer.class, owner.email()))
			.isEqualTo(AdminEmailService.TEST_SENDS_PER_HOUR);
		// Test sends do not count as the automation's own sends.
		assertThat(jdbc.queryForObject("select count(*) from mail_outbox where recipient = ? and kind = 'review_reminder'",
				Integer.class, owner.email()))
			.isZero();
	}

	@Test
	void givenFailedMail_whenReadingTheLog_thenOwnerSeesTheAddressErrorCutInListFullInDetail_andPagesFollowNewestFirst()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String recipient = "dung" + UUID.randomUUID().toString().substring(0, 6) + "@gmail.com";
		String error = "SMTP 550: " + "x".repeat(490);
		long id = jdbc.queryForObject("""
				insert into mail_outbox (kind, recipient, subject, html_body, text_body, status, attempts, last_error)
				values ('verify_email', ?, 'Xác nhận email', '<p>secret link</p>', 'secret link', 'FAILED', 8, ?)
				returning id""", Long.class, recipient, error);
		sent("verify_email", uniqueEmail(), "FAILED", LocalDateTime.now(VN));

		mvc.perform(get("/api/admin/email/log?type=auth&status=failed&size=1&offset=1").with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items.length()").value(1))
			.andExpect(jsonPath("$.items[0].id").value(id))
			.andExpect(jsonPath("$.items[0].recipient").value(recipient))
			.andExpect(jsonPath("$.items[0].error", org.hamcrest.Matchers.hasLength(MailLog.ERROR_PREVIEW)))
			.andExpect(jsonPath("$.total").value(jdbc.queryForObject(
					"select count(*) from mail_outbox where kind in ('verify_email', 'reset_password', 'invite') "
							+ "and status = 'FAILED'",
					Long.class)));
		mvc.perform(get("/api/admin/email/log/" + id).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.recipient").value(recipient))
			.andExpect(jsonPath("$.error").value(error))
			.andExpect(jsonPath("$.subject").value("Xác nhận email"))
			.andExpect(jsonPath("$.html").doesNotExist())
			.andExpect(jsonPath("$.text").doesNotExist());
		mvc.perform(get("/api/admin/email/log?status=bogus").with(signedInAs(owner))).andExpect(status().isBadRequest());
		mvc.perform(get("/api/admin/email/log?size=1001").with(signedInAs(owner))).andExpect(status().isBadRequest());
	}

	@Test
	void maskKeepsFirstCharacterAndDomain() {
		assertThat(MailLog.mask("dung.nguyen@gmail.com")).isEqualTo("d***@gmail.com");
		assertThat(MailLog.mask("a@b.vn")).isEqualTo("a***@b.vn");
		assertThat(MailLog.mask("not-an-address")).isEqualTo("***");
		assertThat(MailLog.mask(null)).isEqualTo("***");
	}

	@Test
	void givenMemberOrReadOnlyAdmin_whenUsingTheScreen_thenMembers403_andUsersReadMayLookButNotSwitchOrSend()
			throws Exception {
		AppUser member = existingUser();
		mvc.perform(get("/api/admin/email").with(signedInAs(member))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/email/log").with(signedInAs(member))).andExpect(status().isForbidden());

		long roleId = jdbc.queryForObject("insert into role (key, name, rank) values (?, 'Reader', 40) returning id",
				Long.class, "RD_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'users.read')", roleId);
		AppUser reader = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, reader.id());

		mvc.perform(get("/api/admin/email").with(signedInAs(reader))).andExpect(status().isOk());
		// Only the site owner reads full addresses in the log.
		String recipient = "reader" + UUID.randomUUID().toString().substring(0, 6) + "@gmail.com";
		sent("verify_email", recipient, "SENT", LocalDateTime.now(VN));
		long mailId = jdbc.queryForObject("select id from mail_outbox where recipient = ?", Long.class, recipient);
		mvc.perform(get("/api/admin/email/log?size=1000").with(signedInAs(reader)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.items[?(@.id == " + mailId + ")].recipient").value("r***@gmail.com"));
		mvc.perform(get("/api/admin/email/log/" + mailId).with(signedInAs(reader)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.recipient").value("r***@gmail.com"));
		mvc.perform(get("/api/admin/email/automations/welcome/preview?locale=en").with(signedInAs(reader)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.html").isNotEmpty());
		toggle(reader, "welcome", false).andExpect(status().isForbidden());
		mvc.perform(post("/api/admin/email/automations/welcome/test").with(signedInAs(reader)).with(xsrf()))
			.andExpect(status().isForbidden());
	}

	private ResultActions toggle(AppUser actor, String key, boolean enabled) throws Exception {
		return mvc.perform(put("/api/admin/email/automations/" + key).with(signedInAs(actor))
			.with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"enabled\": " + enabled + "}"));
	}

	private void sent(String kind, String recipient, String status, LocalDateTime vnTime) {
		Timestamp at = Timestamp.from(vnTime.atZone(VN).toInstant());
		jdbc.update("""
				insert into mail_outbox (kind, recipient, subject, html_body, text_body, status, created_at, sent_at)
				values (?, ?, 's', 'h', 't', ?, ?, ?)""", kind, recipient, status, at,
				"SENT".equals(status) ? at : null);
	}

	private static LocalDateTime vn(int year, int month, int day, int hour, int minute) {
		return LocalDateTime.of(year, month, day, hour, minute);
	}

}
