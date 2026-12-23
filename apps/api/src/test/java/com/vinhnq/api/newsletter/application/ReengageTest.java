package com.vinhnq.api.newsletter.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.FakeMailConfiguration;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import com.vinhnq.api.mail.application.MailAutomations;
import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MarketingCap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/** Who gets the one-time re-engagement mail, when, and how many, against real Postgres. */
class ReengageTest extends IntegrationTestSupport {

	private static final Pattern TOKEN = Pattern.compile("/unsubscribe/\\?token=(v1\\.[0-9]+\\.[A-Za-z0-9_-]{43})");

	@Autowired
	ReengageService reengage;

	@Autowired
	MailAutomations automations;

	/** 10:00 Vietnam time today: inside the default 08:00–21:00 window. */
	private final Instant now = at(LocalTime.of(10, 0));

	/**
	 * Every member left over from other tests counts as already mailed, long ago: each test sees only its own members
	 * and starts with an empty hourly cap.
	 */
	@BeforeEach
	void isolate() {
		awaitEvents();
		jdbc.update("""
				insert into reengage_mail (user_id, sent_at, question) select id, '2000-01-01', 'test' from app_user
				on conflict (user_id) do update set sent_at = '2000-01-01'
				""");
		jdbc.update("update member_mail_day set claimed_at = '2000-01-01'");
		// Campaign mail of other tests counts against the same daily bulk cap.
		jdbc.update("update mail_outbox set sent_at = '2000-01-01' where campaign_id is not null and status = 'SENT'");
	}

	@Test
	void givenInactiveVerifiedMember_whenRun_thenOneMailInTheirLocaleWithQuestionLinkStepTrialAndUnsubscribe()
			throws Exception {
		AppUser en = inactiveMember("en");
		jdbc.update("insert into onboarding (user_id, answer_at) values (?, now() - interval '9 days')", en.id());

		assertThat(reengage.run(now)).isEqualTo(1);

		FakeMailConfiguration.SentMail mail = lastMailTo(en.email());
		assertThat(mail.subject()).isEqualTo("Calling this.save() in the same class: does @Transactional still apply?");
		assertThat(mail.html())
			.contains("http://localhost:3000/en/interview/transactions/transactional-self-invocation-rollback-rules/"
					+ "?ref=email-reengage")
			.contains("A step you have not done yet: run 1 code exercise")
			.contains("Every day you get 3 free Pro trial uses")
			.contains("Turn off reminder, new-post and offer emails")
			.contains("/en/unsubscribe/?token=");
		assertThat(mail.text()).contains("?ref=email-reengage").doesNotContain("<");
		assertThat(mail.listUnsubscribe()).startsWith("<http://localhost:3000/api/newsletter/unsubscribe?token=v1.");
		awaitEvents();
		assertThat(jdbc.queryForObject(
				"select detail from funnel_event where user_id = ? and event = 'reengage_sent'", String.class, en.id()))
			.isEqualTo("code");
		assertThat(jdbc.queryForObject("select pending_step from reengage_mail where user_id = ?", String.class,
				en.id()))
			.isEqualTo("code");

		// Never twice, even a week later.
		assertThat(reengage.run(now.plus(Duration.ofDays(7)))).isZero();
		deliverMail();
		assertThat(mailbox.sentTo(en.email())).hasSize(1);

		// The footer link is the one-click unsubscribe: it opts the member out of marketing mail.
		Matcher token = TOKEN.matcher(mail.html());
		assertThat(token.find()).isTrue();
		mvc.perform(post("/api/newsletter/unsubscribe").param("token", token.group(1))
			.contentType(MediaType.APPLICATION_FORM_URLENCODED)
			.content("List-Unsubscribe=One-Click")).andExpect(status().isNoContent());
		assertThat(optedOut(en)).isTrue();
	}

	@Test
	void givenAdminSwitchedReengagementOff_whenRun_thenNothingIsQueuedOrClaimed_andOnAgainSends() {
		AppUser member = inactiveMember("vi");
		AppUser owner = existingUser(SystemRole.OWNER);
		try {
			automations.setEnabled(owner.id(), MailAutomation.REENGAGE, false);
			assertThat(reengage.run(now)).isZero();
			assertThat(jdbc.queryForObject("select count(*) from reengage_mail where user_id = ?", Integer.class,
					member.id()))
				.isZero();
		}
		finally {
			automations.setEnabled(owner.id(), MailAutomation.REENGAGE, true);
		}
		assertThat(reengage.run(now)).isEqualTo(1);
	}

	@Test
	void givenVietnameseMemberWithNoOnboardingRow_whenRun_thenVietnameseMailAskingForTheFirstStep() {
		AppUser vi = inactiveMember("vi");

		reengage.run(now);

		FakeMailConfiguration.SentMail mail = lastMailTo(vi.email());
		assertThat(mail.subject()).isEqualTo("Gọi this.save() trong cùng class thì @Transactional có chạy không?");
		assertThat(mail.html())
			.contains("http://localhost:3000/interview/transactions/transactional-self-invocation-rollback-rules/"
					+ "?ref=email-reengage")
			.contains("Bước bạn chưa làm: trả lời 1 câu phỏng vấn")
			.contains("Mỗi ngày bạn có 3 lượt dùng thử Pro miễn phí");
	}

	@Test
	void givenRecentActivity_whenRun_thenThoseMembersAreSkipped() {
		AppUser session = inactiveMember("vi");
		jdbc.update("""
				insert into spring_session (primary_id, session_id, creation_time, last_access_time,
				    max_inactive_interval, expiry_time, principal_name)
				values (?, ?, 0, ?, 2592000, ?, ?)
				""", UUID.randomUUID().toString(), UUID.randomUUID().toString(), System.currentTimeMillis(),
				System.currentTimeMillis() + 1_000_000, Long.toString(session.id()));
		AppUser code = inactiveMember("vi");
		jdbc.update("insert into code_progress (user_id, exercise, runs) values (?, 'demo', 1)", code.id());
		AppUser progress = inactiveMember("vi");
		jdbc.update("insert into user_progress (user_id, data, version) values (?, '{}'::jsonb, 1)", progress.id());
		AppUser login = inactiveMember("vi");
		jdbc.update("update app_user set last_login_at = now() - interval '1 day' where id = ?", login.id());
		AppUser trial = inactiveMember("vi");
		jdbc.update("insert into pro_trial_use (user_id, day, kind, item) values (?, current_date, 'ANSWER', 'x/y')",
				trial.id());
		AppUser newcomer = inactiveMember("vi");
		jdbc.update("update app_user set created_at = now() - interval '2 days' where id = ?", newcomer.id());
		AppUser quiet = inactiveMember("vi");

		assertThat(reengage.run(now)).isEqualTo(1);

		assertThat(mailed()).containsExactly(quiet.id());
	}

	@Test
	void givenProStaffUnverifiedOrDisabled_whenRun_thenSkipped() {
		AppUser pro = inactiveMember("vi");
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'MANUAL', "
				+ "now() - interval '20 days', now() + interval '10 days')", pro.id());
		AppUser expiredPro = inactiveMember("vi");
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'MANUAL', "
				+ "now() - interval '20 days', now() - interval '10 days')", expiredPro.id());
		AppUser admin = inactiveMember("vi");
		setRole(admin.id(), SystemRole.ADMIN);
		AppUser editor = inactiveMember("vi");
		setRole(editor.id(), SystemRole.EDITOR);
		AppUser disabled = inactiveMember("vi");
		jdbc.update("update app_user set status = 'DISABLED' where id = ?", disabled.id());
		AppUser unverified = users.createPasswordUser(uniqueEmail(), "P", "vi", false);
		backdate(unverified);
		jdbc.update("insert into password_credential (user_id, password_hash) values (?, '{noop}x')", unverified.id());
		AppUser verified = users.createPasswordUser(uniqueEmail(), "V", "vi", true);
		backdate(verified);
		jdbc.update("insert into password_credential (user_id, password_hash, verified_at) values (?, '{noop}x', now())",
				verified.id());

		reengage.run(now);

		assertThat(mailed()).containsExactlyInAnyOrder(expiredPro.id(), verified.id());
	}

	@Test
	void givenUnsubscribedMembers_whenRun_thenSkippedButEveryoneElseStillGetsIt() {
		AppUser viaLink = inactiveMember("vi");
		users.setNotifyNewPosts(viaLink.id(), false);
		AppUser viaSettings = inactiveMember("vi");
		users.setMarketingConsent(viaSettings, false, null);
		AppUser resubscribed = inactiveMember("vi");
		users.setNotifyNewPosts(resubscribed.id(), false);
		users.setNotifyNewPosts(resubscribed.id(), true);
		AppUser languageOnly = inactiveMember("vi");
		users.updatePreferences(languageOnly, false, "en"); // a language change is not an opt-out
		AppUser newsletterOff = inactiveMember("vi");
		users.updatePreferences(newsletterOff, true, null);
		users.updatePreferences(newsletterOff, false, null); // only new-post mail stops

		reengage.run(now);

		assertThat(optedOut(viaLink)).isTrue();
		assertThat(optedOut(viaSettings)).isTrue();
		assertThat(mailed()).containsExactlyInAnyOrder(resubscribed.id(), languageOnly.id(), newsletterOff.id());
	}

	@Test
	void givenMemberWhoDeclinedAPrompt_whenRun_thenNoMail_andOneNeverAskedGetsIt() {
		AppUser neverAsked = inactiveMember("vi");
		AppUser declined = inactiveMember("vi");
		users.dismissMarketingPrompt(users.requireById(declined.id()));

		reengage.run(now);

		assertThat(mailed()).containsExactly(neverAsked.id());
	}

	@Test
	void givenManyQuietMembersAfterTheDeploy_whenRunAllDay_thenOnlyRecentSignUpsWithinTheDailyCap() {
		AppUser old = inactiveMember("vi");
		jdbc.update("update app_user set created_at = ? where id = ?",
				java.sql.Timestamp.from(now.minus(Duration.ofDays(14))), old.id());
		for (int i = 0; i < 4; i++) {
			inactiveMember("vi");
		}
		ReengageProperties three = new ReengageProperties(true, 3, 50, null, null, 3);

		int sent = 0;
		for (int hour = 0; hour < 10; hour++) {
			sent += reengage.run(now.plus(Duration.ofHours(hour)), three);
		}

		assertThat(sent).isEqualTo(3);
		assertThat(mailed()).hasSize(3).doesNotContain(old.id());
	}


	@Test
	void givenMemberAtTheMonthlyMarketingCap_whenRun_thenSkippedUntilNextMonth() {
		AppUser capped = inactiveMember("vi");
		jdbc.update("insert into marketing_send (user_id, kind) select ?, 'newsletter' from generate_series(1, ?)",
				capped.id(), MarketingCap.PER_MONTH);
		AppUser lastMonth = inactiveMember("vi");
		jdbc.update("insert into marketing_send (user_id, kind, queued_at) select ?, 'newsletter', now() - interval "
				+ "'40 days' from generate_series(1, ?)", lastMonth.id(), MarketingCap.PER_MONTH);

		reengage.run(now);

		assertThat(mailed()).containsExactly(lastMonth.id());
		assertThat(jdbc.queryForObject("select count(*) from marketing_send where user_id = ? and kind = 'reengage'",
				Long.class, lastMonth.id())).isEqualTo(1);
	}

	@Test
	void givenOutsideTheVietnamWindow_whenRun_thenNothingIsQueued() {
		AppUser member = inactiveMember("vi");

		assertThat(reengage.run(at(LocalTime.of(7, 59)))).isZero();
		assertThat(reengage.run(at(LocalTime.of(21, 0)))).isZero();
		assertThat(reengage.run(at(LocalTime.of(23, 30)))).isZero();
		assertThat(reengage.run(now, settings(true, 50))).isEqualTo(1);
		assertThat(mailed()).containsExactly(member.id());
	}

	@Test
	void givenDisabled_whenRun_thenNothingIsQueued() {
		inactiveMember("vi");

		assertThat(reengage.run(now, settings(false, 50))).isZero();
		assertThat(mailed()).isEmpty();
	}

	@Test
	void givenHourlyCap_whenRunRepeatedly_thenAtMostCapPerRollingHourOldestFirst() {
		AppUser first = inactiveMember("vi");
		AppUser second = inactiveMember("vi");
		AppUser third = inactiveMember("vi");
		jdbc.update("update app_user set created_at = created_at - interval '3 days' where id = ?", first.id());
		jdbc.update("update app_user set created_at = created_at - interval '2 days' where id = ?", second.id());

		assertThat(reengage.run(now, settings(true, 2))).isEqualTo(2);
		assertThat(reengage.run(now.plus(Duration.ofMinutes(30)), settings(true, 2))).isZero();
		assertThat(mailed()).containsExactlyInAnyOrder(first.id(), second.id());

		assertThat(reengage.run(now.plus(Duration.ofMinutes(61)), settings(true, 2))).isEqualTo(1);
		assertThat(mailed()).contains(third.id());
	}

	@Test
	void givenTwoInstancesRunAtOnce_whenBothFinish_thenEveryMemberGetsExactlyOneMail() throws Exception {
		List<AppUser> members = new ArrayList<>();
		for (int i = 0; i < 6; i++) {
			members.add(inactiveMember(i % 2 == 0 ? "vi" : "en"));
		}
		CountDownLatch start = new CountDownLatch(1);
		Callable<Integer> run = () -> {
			start.await();
			return reengage.run(now);
		};
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			Future<Integer> a = pool.submit(run);
			Future<Integer> b = pool.submit(run);
			start.countDown();
			assertThat(a.get() + b.get()).isEqualTo(6);
		}
		finally {
			pool.shutdownNow();
		}

		assertThat(mailed()).hasSize(6);
		for (AppUser member : members) {
			assertThat(jdbc.queryForObject("select count(*) from mail_outbox where recipient = ? and kind = 'reengage'",
					Integer.class, member.email()))
				.isEqualTo(1);
		}
	}

	/** A verified (Google) member who signed up 10 days ago, never asked for consent, and has done nothing since. */
	private AppUser inactiveMember(String locale) {
		AppUser user = existingUser();
		jdbc.update("update app_user set locale = ? where id = ?", locale, user.id());
		backdate(user);
		return users.requireById(user.id());
	}

	private void backdate(AppUser user) {
		awaitEvents(); // the sign-up funnel event is written after the commit
		jdbc.update("update app_user set created_at = now() - interval '10 days', last_login_at = now() - interval "
				+ "'10 days' where id = ?", user.id());
		jdbc.update("update funnel_event set created_at = now() - interval '10 days' where user_id = ?", user.id());
	}

	private List<Long> mailed() {
		return jdbc.queryForList("select user_id from reengage_mail where sent_at > '2000-01-02'", Long.class);
	}

	private boolean optedOut(AppUser user) {
		return Boolean.TRUE.equals(jdbc.queryForObject(
				"select marketing_opt_out_at is not null from app_user where id = ?", Boolean.class, user.id()));
	}

	private static ReengageProperties settings(boolean enabled, int hourlyCap) {
		return new ReengageProperties(enabled, 3, hourlyCap, null, null, null);
	}

	private static Instant at(LocalTime time) {
		return ZonedDateTime.now(ReengageService.ZONE).with(time).toInstant();
	}

}
