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
import com.vinhnq.api.referral.application.ReferralService;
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
 * referral waits until that account is verified and then pays +7 days Pro to both, stacked on any current Pro, within
 * the referrer's monthly caps; self-referrals and replays pay nothing.
 */
class ReferralsTest extends IntegrationTestSupport {

	static final String PASSWORD = "correct horse battery";

	static final String VERIFY_LINK = "http://localhost:3000/api/auth/verify?token=";

	@Autowired
	ReferralService referrals;

	@Autowired
	EntitlementService entitlements;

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

	/** {@code count} friends already rewarded this month, {@code days} referrer days each. */
	private void alreadyRewarded(AppUser referrer, int count, int days) {
		for (int i = 0; i < count; i++) {
			AppUser friend = existingUser();
			jdbc.update("""
					insert into referral (referrer_id, referred_user_id, status, referrer_days, referred_days, rewarded_at)
					values (?, ?, 'REWARDED', ?, 7, now())
					""", referrer.id(), friend.id(), days);
		}
	}

	@Test
	void givenMember_whenOpeningInvitePage_thenStableUnguessableCode_andReferrerMarkerCookie() throws Exception {
		AppUser member = existingUser();
		var result = mvc.perform(get("/api/me/referral").with(signedInAs(member)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.joined").value(0))
			.andExpect(jsonPath("$.rewardDays").value(7))
			.andExpect(jsonPath("$.monthDaysLeft").value(30))
			.andExpect(jsonPath("$.monthRewardsLeft").value(10))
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
	void givenPasswordSignupWithLink_whenNotVerified_thenNothing_andWhenVerified_thenBothGetSevenDays() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		String email = uniqueEmail();
		register(email, "Tran Thi B", new Cookie("sr_rf", code));
		long friendId = userIdOf(email);
		assertThat(statusOf(friendId)).isEqualTo("PENDING");
		assertThat(referralEntitlements(friendId)).isZero();
		assertThat(referralEntitlements(referrer.id())).isZero();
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
			.andExpect(jsonPath("$.monthDaysLeft").value(23))
			.andExpect(jsonPath("$.monthRewardsLeft").value(9));
	}

	@Test
	void givenGoogleSignupWithLink_thenRewardedAtOnce() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", "R-" + code.toUpperCase()));
		assertThat(statusOf(friend.id())).isEqualTo("REWARDED");
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isEqualTo(1);
	}

	@Test
	void givenReferrerWithPaidPro_whenRewarded_thenSevenDaysStackOnTheCurrentEnd() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		Instant paidEnd = Instant.now().plus(Duration.ofDays(30)).truncatedTo(ChronoUnit.SECONDS);
		entitlements.grant(referrer.id(), EntitlementSource.PAYMENT, null, paidEnd, null, "paid", null);

		googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));

		assertThat(proEnd(referrer.id())).isEqualTo(paidEnd.plus(Duration.ofDays(7)));
	}

	@Test
	void givenReferrerNearTheMonthlyDayCap_thenLastRewardIsCut_andFriendStillGetsSeven() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		alreadyRewarded(referrer, 4, 7);

		AppUser fifth = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));
		AppUser sixth = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));

		assertThat(jdbc.queryForObject("select referrer_days from referral where referred_user_id = ?", Integer.class,
				fifth.id())).isEqualTo(2);
		assertThat(jdbc.queryForObject("select referrer_days from referral where referred_user_id = ?", Integer.class,
				sixth.id())).isZero();
		assertThat(jdbc.queryForObject("select reason from referral where referred_user_id = ?", String.class,
				sixth.id())).isEqualTo(ReferralService.MONTHLY_CAP);
		assertThat(referralEntitlements(referrer.id())).isEqualTo(1);
		assertThat(referralEntitlements(sixth.id())).isEqualTo(1);
		mvc.perform(get("/api/me/referral").with(signedInAs(referrer))).andExpect(jsonPath("$.monthDaysLeft").value(0));
	}

	@Test
	void givenTenRewardsThisMonth_thenReferrerGetsNoMoreDays() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		alreadyRewarded(referrer, 10, 0);

		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));

		assertThat(referralEntitlements(referrer.id())).isZero();
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
	}

	@Test
	void givenSameMailboxOrSameBrowser_thenBlocked_andVerificationPaysNothing() throws Exception {
		String local = "a.b" + UUID.randomUUID().toString().substring(0, 8);
		AppUser referrer = users.upsert(google(local + "@gmail.com"));
		String code = codeOf(referrer);

		String alias = local.replace(".", "") + "+second@gmail.com";
		register(alias, "Alias", new Cookie("sr_rf", code));
		verify(alias);
		assertThat(statusOf(userIdOf(alias))).isEqualTo("BLOCKED");
		assertThat(jdbc.queryForObject("select reason from referral where referred_user_id = ?", String.class,
				userIdOf(alias))).isEqualTo(ReferralService.SAME_EMAIL);

		String sameBrowser = uniqueEmail();
		register(sameBrowser, "Second", new Cookie("sr_rf", code), new Cookie("sr_rr", code));
		verify(sameBrowser);
		assertThat(jdbc.queryForObject("select reason from referral where referred_user_id = ?", String.class,
				userIdOf(sameBrowser))).isEqualTo(ReferralService.SAME_DEVICE);

		assertThat(referralEntitlements(referrer.id())).isZero();
		assertThat(referralEntitlements(userIdOf(alias))).isZero();
		assertThat(referralEntitlements(userIdOf(sameBrowser))).isZero();
	}

	@Test
	void givenRewardedReferral_whenEventsReplayed_thenNoSecondGrant() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		String email = uniqueEmail();
		register(email, "Le Van C", new Cookie("sr_rf", code));
		verify(email);
		long friendId = userIdOf(email);
		Instant end = proEnd(referrer.id());

		users.emailVerified(friendId);
		assertThat(referrals.reward(friendId)).isFalse();
		assertThat(referrals.capture(friendId, code, null)).isFalse();
		awaitEvents();

		assertThat(referralEntitlements(friendId)).isEqualTo(1);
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
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		setStatus(referrer.id(), UserStatus.DISABLED);
		AppUser friend = googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));
		assertThat(referralEntitlements(friend.id())).isEqualTo(1);
		assertThat(referralEntitlements(referrer.id())).isZero();
	}

	@Test
	void givenAdmin_thenOverviewShowsThisMonth_andMembersAreForbidden() throws Exception {
		AppUser referrer = existingUser();
		String code = codeOf(referrer);
		googleSignupWith(uniqueEmail(), new Cookie("sr_rf", code));
		AppUser admin = existingUser(SystemRole.ADMIN);
		mvc.perform(get("/api/admin/referrals").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.rewardedThisMonth").isNumber())
			.andExpect(jsonPath("$.topReferrers").isArray());
		mvc.perform(get("/api/admin/referrals").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
	}

}
