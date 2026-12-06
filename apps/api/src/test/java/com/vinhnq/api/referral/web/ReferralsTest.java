package com.vinhnq.api.referral.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.referral.application.ReferralJob;
import com.vinhnq.api.referral.application.ReferralService;
import com.vinhnq.api.referral.application.ReferralService.Outcome;
import com.vinhnq.api.user.domain.AppUser;
import com.vinhnq.api.user.domain.UserStatus;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Given a member's invite link (cookie sr_rf from the web proxy), When a friend creates an account with it, Then the
 * referral waits until that friend is verified AND learned 5 interview questions on 2 different days within 14 days,
 * and then pays +7 days Pro to the friend and, when eligible (3 days old, 5 questions learned) and within the caps
 * (10 rewards a month, 60 days in total), to the referrer; otherwise it expires. Self-referrals and replays pay nothing.
 */
class ReferralsTest extends IntegrationTestSupport {

	static final String PASSWORD = "correct horse battery";

	static final String VERIFY_LINK = "http://localhost:3000/api/auth/verify?token=";

	@Autowired
	ReferralService referrals;

	@Autowired
	EntitlementService entitlements;

	@Autowired
	ReferralJob job;

	@AfterEach
	void clearRequest() {
		RequestContextHolder.resetRequestAttributes();
	}

	private String codeOf(AppUser user) throws Exception {
		String json = mvc.perform(get("/api/me/referral").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return JsonPath.read(json, "$.code");
	}

	private void register(String email, String name, Cookie... cookies) throws Exception {
		var request = post("/api/auth/register").with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"email\":\"" + email + "\",\"password\":\"" + PASSWORD + "\",\"name\":\"" + name + "\"}");
		if (cookies.length > 0) {
			request.cookie(cookies);
		}
		mvc.perform(request).andExpect(status().isAccepted());
	}

	private void verify(String email) throws Exception {
		String token = tokenIn(lastMailTo(email), VERIFY_LINK);
		mvc.perform(get("/api/auth/verify").param("token", token)).andExpect(status().isFound());
	}

	private long userIdOf(String email) {
		return users.findByEmail(email).orElseThrow().id();
	}

	private int referralEntitlements(long userId) {
		return jdbc.queryForObject("select count(*) from entitlement where user_id = ? and source = 'REFERRAL'",
				Integer.class, userId);
	}

	private String statusOf(long referredUserId) {
		return jdbc.queryForObject("select status from referral where referred_user_id = ?", String.class,
				referredUserId);
	}

	private String reasonOf(long referredUserId) {
		return jdbc.queryForObject("select reason from referral where referred_user_id = ?", String.class,
				referredUserId);
	}

	private int referrerDaysOf(long referredUserId) {
		return jdbc.queryForObject("select referrer_days from referral where referred_user_id = ?", Integer.class,
				referredUserId);
	}

	private Instant proEnd(long userId) {
		return entitlements.status(userId).expiresAt();
	}

	/** A Google sign-up during a request that carries these cookies (what the OAuth callback sees). */
	private AppUser googleSignupWith(String email, Cookie... cookies) {
		MockHttpServletRequest request = new MockHttpServletRequest();
		request.setCookies(cookies);
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
		try {
			return users.upsert(google(email));
		}
		finally {
			RequestContextHolder.resetRequestAttributes();
		}
	}

	/** {@code count} friends already rewarded {@code monthsAgo} months ago, {@code days} referrer days each. */
	private void alreadyRewarded(AppUser referrer, int count, int days, int monthsAgo) {
		for (int i = 0; i < count; i++) {
			AppUser friend = existingUser();
			jdbc.update("""
					insert into referral (referrer_id, referred_user_id, status, referrer_days, referred_days, rewarded_at)
					values (?, ?, 'REWARDED', ?, 7, now() - make_interval(months => ?))
					""", referrer.id(), friend.id(), days, monthsAgo);
		}
	}

	/** The member's synced progress: one interview-question card answered at each of {@code answeredAt}. */
	private void studied(long userId, Instant... answeredAt) {
		StringBuilder cards = new StringBuilder();
		for (int i = 0; i < answeredAt.length; i++) {
			cards.append(i == 0 ? "" : ",")
				.append("\"kb-q")
				.append(i)
				.append("\":{\"box\":1,\"due\":0,\"at\":")
				.append(answeredAt[i].toEpochMilli())
				.append('}');
		}
		String data = "{\"version\":1,\"nodes\":{},\"reading\":{},\"cards\":{" + cards + "}}";
		jdbc.update("""
				insert into user_progress (user_id, data, version) values (?, ?::jsonb, 1)
				on conflict (user_id) do update set data = excluded.data, version = user_progress.version + 1
				""", userId, data);
	}

	/** 5 questions on 2 different Vietnam days: 3 yesterday, 2 now. */
	private void studiedEnough(long userId) {
		Instant now = Instant.now();
		Instant yesterday = now.minus(Duration.ofDays(1));
		studied(userId, yesterday, yesterday, yesterday, now, now);
	}

	/** Moves the friend's referral (and so its 14-day window) back in time. */
	private void capturedDaysAgo(long referredUserId, int days) {
		jdbc.update("update referral set created_at = created_at - make_interval(days => ?) where referred_user_id = ?",
				days, referredUserId);
	}

	/** A referrer who can earn days: account 10 days old, 5 questions learned. */
	private AppUser eligibleReferrer() {
		AppUser referrer = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '10 days' where id = ?", referrer.id());
		Instant longAgo = Instant.now().minus(Duration.ofDays(9));
		studied(referrer.id(), longAgo, longAgo, longAgo, longAgo, longAgo);
		return referrer;
	}

	/** A Google friend through the link who then studied enough (referral captured 2 days ago). */
	private AppUser activeFriendOf(String code) {
		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));
		capturedDaysAgo(friend.id(), 2);
		studiedEnough(friend.id());
		return friend;
	}

	@Test
	void givenMember_whenOpeningInvitePage_thenStableUnguessableCode_rules_andReferrerMarkerCookie() throws Exception {
		AppUser member = existingUser();
		var result = mvc.perform(get("/api/me/referral").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.joined").value(0))
			.andExpect(jsonPath("$.rewardDays").value(7))
			.andExpect(jsonPath("$.daysLeft").value(60))
			.andExpect(jsonPath("$.dayCap").value(60))
			.andExpect(jsonPath("$.monthRewardsLeft").value(10))
			.andExpect(jsonPath("$.minQuestions").value(5))
			.andExpect(jsonPath("$.minActiveDays").value(2))
			.andExpect(jsonPath("$.windowDays").value(14))
			.andReturn();
		String code = JsonPath.read(result.getResponse().getContentAsString(), "$.code");
		assertThat(code).matches("[a-z2-7]{8}");
		assertThat((String) JsonPath.read(result.getResponse().getContentAsString(), "$.link")).endsWith("/?ref=r-" + code);
		assertThat(result.getResponse().getCookie("sr_rr").getValue()).isEqualTo(code);
		assertThat(result.getResponse().getCookie("sr_rr").isHttpOnly()).isTrue();
		assertThat(codeOf(member)).isEqualTo(code);
		assertThat(codeOf(existingUser())).isNotEqualTo(code);
		mvc.perform(get("/api/me/referral")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenGoogleSignupWithLink_whenNothingStudiedYet_thenNotPaid_stillPending() throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);

		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", "R-" + code.toUpperCase()));
		job.run(Instant.now());

		assertThat(statusOf(friend.id())).isEqualTo("PENDING");
		assertThat(referralEntitlements(friend.id())).isZero();
		assertThat(referralEntitlements(referrer.id())).isZero();
	}

	@Test
	void givenVerifiedFriend_whenFiveQuestionsOnOneDayOnly_thenStillWaiting() throws Exception {
		AppUser referrer = eligibleReferrer();
		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", codeOf(referrer)));
		Instant now = Instant.now();
		studied(friend.id(), now, now, now, now, now);

		assertThat(referrals.settle(friend.id(), now)).isEqualTo(Outcome.WAITING);
		assertThat(statusOf(friend.id())).isEqualTo("PENDING");
		assertThat(referralEntitlements(friend.id())).isZero();
	}

	@Test
	void givenPasswordSignupWithLink_whenVerifiedAndStudiedFiveQuestionsOnTwoDays_thenBothGetSevenDays()
			throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);
		String email = uniqueEmail();
		register(email, "Tran Thi B", new Cookie("sr_rf", code));
		long friendId = userIdOf(email);
		capturedDaysAgo(friendId, 2);
		studiedEnough(friendId);
		job.run(Instant.now());
		assertThat(statusOf(friendId)).as("not verified yet").isEqualTo("PENDING");
		mvc.perform(get("/api/me/referral").with(signedInAs(referrer))).andExpect(jsonPath("$.pending").value(1));

		Instant before = Instant.now();
		verify(email);

		assertThat(statusOf(friendId)).isEqualTo("REWARDED");
		assertThat(proEnd(friendId)).isBetween(before.plus(Duration.ofDays(7)), Instant.now().plus(Duration.ofDays(7)));
		assertThat(proEnd(referrer.id())).isBetween(before.plus(Duration.ofDays(7)),
				Instant.now().plus(Duration.ofDays(7)));
		assertThat(entitlements.status(friendId).source()).isEqualTo(EntitlementSource.REFERRAL);
		var mail = lastMailTo(referrer.email());
		assertThat(mail.subject()).contains("+7").contains("Tran Thi B").doesNotContain(email);
		assertThat(mail.text()).doesNotContain(email);
		mvc.perform(get("/api/me/referral").with(signedInAs(referrer)))
			.andExpect(jsonPath("$.joined").value(1))
			.andExpect(jsonPath("$.pending").value(0))
			.andExpect(jsonPath("$.daysEarned").value(7))
			.andExpect(jsonPath("$.daysLeft").value(53))
			.andExpect(jsonPath("$.monthRewardsLeft").value(9));
	}

	@Test
	void givenGoogleFriendWhoStudiedEnough_whenJobRuns_thenBothPaid_andSecondRunPaysNothing() throws Exception {
		AppUser referrer = eligibleReferrer();
		AppUser friend = activeFriendOf(codeOf(referrer));

		job.run(Instant.now());
		job.run(Instant.now());

		assertThat(statusOf(friend.id())).isEqualTo("REWARDED");
		assertThat(reasonOf(friend.id())).isNull();
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isEqualTo(1);
	}

	@Test
	void givenFriendWhoDidNotStudyWithinFourteenDays_whenJobRuns_thenExpiredNotActivated_andNothingPaid()
			throws Exception {
		AppUser referrer = eligibleReferrer();
		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", codeOf(referrer)));
		capturedDaysAgo(friend.id(), 15);
		studiedEnough(friend.id()); // studied, but after the window closed

		job.run(Instant.now());

		assertThat(statusOf(friend.id())).isEqualTo("EXPIRED");
		assertThat(reasonOf(friend.id())).isEqualTo(ReferralService.NOT_ACTIVATED);
		assertThat(referralEntitlements(friend.id())).isZero();
		assertThat(referralEntitlements(referrer.id())).isZero();
		assertThat(referrals.settle(friend.id(), Instant.now())).isEqualTo(Outcome.NONE);
	}

	@Test
	void givenReferrerYoungerThanThreeDays_whenFriendActivates_thenFriendPaid_referrerZero_notEligible()
			throws Exception {
		AppUser referrer = existingUser();
		Instant now = Instant.now();
		studied(referrer.id(), now, now, now, now, now);
		AppUser friend = activeFriendOf(codeOf(referrer));

		job.run(Instant.now());

		assertThat(statusOf(friend.id())).isEqualTo("REWARDED");
		assertThat(referrerDaysOf(friend.id())).isZero();
		assertThat(reasonOf(friend.id())).isEqualTo(ReferralService.REFERRER_NOT_ELIGIBLE);
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isZero();
	}

	@Test
	void givenReferrerWithFewerThanFiveQuestions_whenFriendActivates_thenFriendPaid_referrerZero() throws Exception {
		AppUser referrer = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '10 days' where id = ?", referrer.id());
		studied(referrer.id(), Instant.now(), Instant.now());
		AppUser friend = activeFriendOf(codeOf(referrer));

		job.run(Instant.now());

		assertThat(reasonOf(friend.id())).isEqualTo(ReferralService.REFERRER_NOT_ELIGIBLE);
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isZero();
	}

	@Test
	void givenReferrerWithPaidPro_whenRewarded_thenSevenDaysStackOnTheCurrentEnd() throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);
		Instant paidEnd = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.SECONDS);
		entitlements.grant(referrer.id(), EntitlementSource.PAYMENT, null, paidEnd, null, "paid", null);

		activeFriendOf(code);
		job.run(Instant.now());

		assertThat(proEnd(referrer.id())).isEqualTo(paidEnd.plus(Duration.ofDays(7)));
	}

	@Test
	void givenReferrerNearTheLifetimeCap_thenLastRewardIsCutToWhatIsLeft_thenZero_andFriendStillGetsSeven()
			throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);
		alreadyRewarded(referrer, 8, 7, 3); // 56 days, months ago: the monthly count is 0

		AppUser ninth = activeFriendOf(code);
		job.run(Instant.now());
		AppUser tenth = activeFriendOf(code);
		job.run(Instant.now());

		assertThat(referrerDaysOf(ninth.id())).isEqualTo(4);
		assertThat(reasonOf(ninth.id())).isEqualTo(ReferralService.LIFETIME_CAP);
		assertThat(referrerDaysOf(tenth.id())).isZero();
		assertThat(reasonOf(tenth.id())).isEqualTo(ReferralService.LIFETIME_CAP);
		assertThat(referralEntitlements(referrer.id())).isEqualTo(1);
		assertThat(referralEntitlements(tenth.id())).isEqualTo(1);
		mvc.perform(get("/api/me/referral").with(signedInAs(referrer))).andExpect(jsonPath("$.daysLeft").value(0));
	}

	@Test
	void givenTenRewardsThisMonth_thenReferrerGetsNoMoreDays_monthlyCap() throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);
		alreadyRewarded(referrer, 10, 0, 0);

		AppUser friend = activeFriendOf(code);
		job.run(Instant.now());

		assertThat(reasonOf(friend.id())).isEqualTo(ReferralService.MONTHLY_CAP);
		assertThat(referralEntitlements(referrer.id())).isZero();
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
	}

	@Test
	void givenSameMailboxOrSameBrowser_thenBlocked_andStudyingPaysNothing() throws Exception {
		String local = "a.b" + UUID.randomUUID().toString().substring(0, 8);
		AppUser referrer = users.upsert(google(local + "@gmail.com"));
		String code = codeOf(referrer);

		String alias = local.replace(".", "") + "+second@gmail.com";
		register(alias, "Alias", new Cookie("sr_rf", code));
		verify(alias);
		studiedEnough(userIdOf(alias));
		assertThat(statusOf(userIdOf(alias))).isEqualTo("BLOCKED");
		assertThat(reasonOf(userIdOf(alias))).isEqualTo(ReferralService.SAME_EMAIL);

		String sameBrowser = uniqueEmail();
		register(sameBrowser, "Second", new Cookie("sr_rf", code), new Cookie("sr_rr", code));
		verify(sameBrowser);
		assertThat(reasonOf(userIdOf(sameBrowser))).isEqualTo(ReferralService.SAME_DEVICE);
		job.run(Instant.now());

		assertThat(referralEntitlements(referrer.id())).isZero();
		assertThat(referralEntitlements(userIdOf(alias))).isZero();
		assertThat(referralEntitlements(userIdOf(sameBrowser))).isZero();
	}

	@Test
	void givenRewardedReferral_whenEventsReplayed_thenNoSecondGrant() throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);
		AppUser friend = activeFriendOf(code);
		job.run(Instant.now());
		Instant end = proEnd(referrer.id());

		users.emailVerified(friend.id());
		assertThat(referrals.settle(friend.id(), Instant.now())).isEqualTo(Outcome.NONE);
		assertThat(referrals.capture(friend.id(), code, null)).isFalse();
		awaitEvents();

		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isEqualTo(1);
		assertThat(proEnd(referrer.id())).isEqualTo(end);
	}

	@Test
	void givenUnknownOrMalformedCode_thenNoReferral() throws Exception {
		String email = uniqueEmail();
		register(email, "Nobody", new Cookie("sr_rf", "zzzzzzzz"));
		AppUser other = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", "'; drop table referral;--"));
		assertThat(jdbc.queryForObject("select count(*) from referral where referred_user_id in (?, ?)", Integer.class,
				userIdOf(email), other.id())).isZero();
	}

	@Test
	void givenDisabledReferrer_thenFriendPaid_butReferrerNot() throws Exception {
		AppUser referrer = eligibleReferrer();
		String code = codeOf(referrer);
		setStatus(referrer.id(), UserStatus.DISABLED);
		AppUser friend = activeFriendOf(code);
		job.run(Instant.now());
		assertThat(reasonOf(friend.id())).isEqualTo(ReferralService.REFERRER_INACTIVE);
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isZero();
	}

	@Test
	void givenAdmin_thenOverviewShowsThisMonth_andMembersAreForbidden() throws Exception {
		AppUser referrer = eligibleReferrer();
		activeFriendOf(codeOf(referrer));
		job.run(Instant.now());
		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/admin/referrals").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.rewardedThisMonth").isNumber())
			.andExpect(jsonPath("$.topReferrers").isArray());
		mvc.perform(get("/api/admin/referrals").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
	}

}
