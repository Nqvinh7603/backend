package com.vinhnq.api.referral.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/**
 * Given referrals in every state, When an admin opens the review list, Then it filters by status (default: blocked, or
 * pending for more than 3 days), searches both people and pages newest first with the friend's evidence; When an admin
 * approves a BLOCKED or EXPIRED referral, Then both sides get what the automatic settlement would give (caps need
 * overrideCaps), once; When an admin blocks a PENDING referral, Then it never pays; a REWARDED one cannot be blocked.
 * Every action is audited without emails; members are denied, users.read alone can only read, nobody acts on a
 * referral they are part of or on people ranked as high as them.
 */
class AdminReferralsTest extends IntegrationTestSupport {

	private long referral(AppUser referrer, AppUser friend, String status, String reason, int daysAgo) {
		return jdbc.queryForObject("""
				insert into referral (referrer_id, referred_user_id, status, reason, created_at, verified_at)
				values (?, ?, ?, ?, now() - make_interval(days => ?), now() - make_interval(days => ?))
				returning id
				""", Long.class, referrer.id(), friend.id(), status, reason, daysAgo, daysAgo);
	}

	/** A referrer who can earn days: account 10 days old, 5 interview questions learned. */
	private AppUser eligibleReferrer() {
		AppUser referrer = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '10 days' where id = ?", referrer.id());
		long at = Instant.now().minus(Duration.ofDays(9)).toEpochMilli();
		StringBuilder cards = new StringBuilder();
		for (int i = 0; i < 5; i++) {
			cards.append(i == 0 ? "" : ",").append("\"kb-q").append(i).append("\":{\"box\":1,\"due\":0,\"at\":").append(at)
				.append('}');
		}
		jdbc.update("insert into user_progress (user_id, data, version) values (?, ?::jsonb, 1)", referrer.id(),
				"{\"version\":1,\"nodes\":{},\"reading\":{},\"cards\":{" + cards + "}}");
		return referrer;
	}

	private void viewed(long userId, String question, Instant at) {
		jdbc.update("""
				insert into question_view (user_id, day, question, session_hash, first_at, last_at)
				values (?, cast((cast(? as timestamptz) at time zone 'Asia/Ho_Chi_Minh') as date), ?, repeat('a', 64), ?, ?)
				""", userId, Timestamp.from(at), question, Timestamp.from(at), Timestamp.from(at));
	}

	/** {@code count} friends rewarded this month, {@code days} referrer days each. */
	private void rewardedThisMonth(AppUser referrer, int count, int days) {
		for (int i = 0; i < count; i++) {
			jdbc.update("""
					insert into referral (referrer_id, referred_user_id, status, referrer_days, referred_days, rewarded_at)
					values (?, ?, 'REWARDED', ?, 7, now())
					""", referrer.id(), existingUser().id(), days);
		}
	}

	private int referralDays(long userId) {
		Integer days = jdbc.queryForObject("""
				select coalesce(sum(extract(epoch from expires_at - starts_at) / 86400), 0)::int from entitlement
				where user_id = ? and source = 'REFERRAL' and revoked_at is null
				""", Integer.class, userId);
		return days == null ? 0 : days;
	}

	private String column(long id, String column) {
		return jdbc.queryForObject("select " + column + "::text from referral where id = ?", String.class, id);
	}

	private org.springframework.test.web.servlet.ResultActions approve(AppUser actor, long id, Boolean override)
			throws Exception {
		var request = post("/api/admin/referrals/{id}/approve", id).with(signedInAs(actor)).with(xsrf());
		if (override != null) {
			request.contentType(MediaType.APPLICATION_JSON).content("{\"overrideCaps\":" + override + "}");
		}
		return mvc.perform(request);
	}

	private org.springframework.test.web.servlet.ResultActions block(AppUser actor, long id) throws Exception {
		return mvc.perform(post("/api/admin/referrals/{id}/block", id).with(signedInAs(actor)).with(xsrf()));
	}

	private List<Integer> ids(String json) {
		return JsonPath.read(json, "$.items[*].id");
	}

	private String list(AppUser actor, String query) throws Exception {
		return mvc.perform(get("/api/admin/referrals/list?" + query).with(signedInAs(actor)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	private String uniqueName() {
		return "Ref" + UUID.randomUUID().toString().substring(0, 8);
	}

	@Test
	void givenReferralsInEveryState_whenListing_thenDefaultIsNeedsReview_filtersWork_andSearchMatchesEitherSide()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser referrer = existingUser();
		String name = uniqueName();
		jdbc.update("update app_user set name = ? where id = ?", name, referrer.id());
		long blocked = referral(referrer, existingUser(), "BLOCKED", "same_device", 1);
		long stale = referral(referrer, existingUser(), "PENDING", null, 4);
		long fresh = referral(referrer, existingUser(), "PENDING", null, 1);
		long rewarded = referral(referrer, existingUser(), "REWARDED", null, 5);
		long expired = referral(referrer, existingUser(), "EXPIRED", "not_activated", 20);

		assertThat(ids(list(owner, "q=" + name))).containsExactly((int) stale, (int) blocked);
		assertThat(ids(list(owner, "status=ALL&q=" + name))).containsExactly((int) expired, (int) rewarded,
				(int) fresh, (int) stale, (int) blocked);
		assertThat(ids(list(owner, "status=pending&q=" + name))).containsExactly((int) fresh, (int) stale);
		assertThat(ids(list(owner, "status=EXPIRED&q=" + name))).containsExactly((int) expired);

		AppUser friend = existingUser();
		String friendName = uniqueName();
		jdbc.update("update app_user set name = ? where id = ?", friendName, friend.id());
		long byFriend = referral(referrer, friend, "BLOCKED", "same_email", 1);
		assertThat(ids(list(owner, "status=ALL&q=" + friendName.toLowerCase()))).containsExactly((int) byFriend);
		assertThat(ids(list(owner, "status=ALL&q=" + friend.email().toUpperCase()))).containsExactly((int) byFriend);
		assertThat(ids(list(owner, "status=ALL&q=%25" + name))).isEmpty();

		mvc.perform(get("/api/admin/referrals/list?status=NOPE").with(signedInAs(owner)))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenMoreThanAPage_whenPagingByNumber_thenNewestFirst_noDuplicates_totalMatchesFilter() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser referrer = existingUser();
		String name = uniqueName();
		jdbc.update("update app_user set name = ? where id = ?", name, referrer.id());
		List<Integer> created = new ArrayList<>();
		for (int i = 0; i < 5; i++) {
			created.add(0, (int) referral(referrer, existingUser(), "BLOCKED", "same_device", 1));
		}

		String first = list(owner, "q=" + name + "&size=3");
		String second = list(owner, "q=" + name + "&size=3&page=1");
		assertThat(ids(first)).containsExactlyElementsOf(created.subList(0, 3));
		assertThat(ids(second)).containsExactlyElementsOf(created.subList(3, 5));
		assertThat((Integer) JsonPath.read(first, "$.total")).isEqualTo(5);
		assertThat((Integer) JsonPath.read(second, "$.total")).isEqualTo(5);
		assertThat((Integer) JsonPath.read(second, "$.page")).isEqualTo(1);
		assertThat((Integer) JsonPath.read(second, "$.size")).isEqualTo(3);
		// The count follows the status filter, like the rows.
		String rewarded = list(owner, "q=" + name + "&status=REWARDED");
		assertThat(ids(rewarded)).isEmpty();
		assertThat((Integer) JsonPath.read(rewarded, "$.total")).isZero();
	}

	@Test
	void givenFriendWhoStudied_whenListing_thenEvidenceCountsServerItemsAndDays_andEmailVerified() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser friend = existingUser();
		long id = referral(existingUser(), friend, "BLOCKED", "same_device", 2);
		Instant now = Instant.now();
		viewed(friend.id(), "java/q1", now.minus(Duration.ofDays(1)));
		viewed(friend.id(), "java/q2", now.minus(Duration.ofDays(1)));
		viewed(friend.id(), "java/q3", now);

		mvc.perform(get("/api/admin/referrals/{id}", id).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("BLOCKED"))
			.andExpect(jsonPath("$.reason").value("same_device"))
			.andExpect(jsonPath("$.friend.id").value(friend.id()))
			.andExpect(jsonPath("$.evidence.items").value(3))
			.andExpect(jsonPath("$.evidence.days").value(2))
			.andExpect(jsonPath("$.evidence.emailVerified").value(true))
			.andExpect(jsonPath("$.evidence.minItems").value(5));
	}

	@Test
	void givenBlockedReferral_whenApproved_thenBothGetTheSettlementDays_reasonKept_approverStored_audited_once()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser referrer = eligibleReferrer();
		AppUser friend = existingUser();
		long id = referral(referrer, friend, "BLOCKED", "same_device", 2);

		mvc.perform(get("/api/admin/referrals/{id}/preview", id).with(signedInAs(owner)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.approvable").value(true))
			.andExpect(jsonPath("$.referredDays").value(7))
			.andExpect(jsonPath("$.referrerDays").value(7))
			.andExpect(jsonPath("$.capped").value(false));
		approve(owner, id, null).andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("REWARDED"))
			.andExpect(jsonPath("$.reason").value("same_device"))
			.andExpect(jsonPath("$.referrerDays").value(7))
			.andExpect(jsonPath("$.referredDays").value(7))
			.andExpect(jsonPath("$.approvedAt").isNotEmpty());

		assertThat(referralDays(friend.id())).isEqualTo(7);
		assertThat(referralDays(referrer.id())).isEqualTo(7);
		assertThat(column(id, "approved_by")).isEqualTo(String.valueOf(owner.id()));
		assertThat(auditRows("referral.approve", "referral:" + id)).isEqualTo(1);
		String detail = jdbc.queryForObject("select detail::text from audit_log where action = ? and target = ?",
				String.class, "referral.approve", "referral:" + id);
		assertThat(detail).contains("\"from\": \"BLOCKED\"", "\"to\": \"REWARDED\"", "same_device").doesNotContain("@");

		approve(owner, id, null).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REWARDED"));
		assertThat(referralDays(friend.id())).isEqualTo(7);
		assertThat(referralDays(referrer.id())).isEqualTo(7);
		assertThat(auditRows("referral.approve", "referral:" + id)).isEqualTo(1);
		mvc.perform(get("/api/admin/referrals/{id}/preview", id).with(signedInAs(owner)))
			.andExpect(jsonPath("$.approvable").value(false));
	}

	@Test
	void givenExpiredReferral_andIneligibleReferrer_whenApproved_thenFriendGetsSeven_referrerNothing_noOverrideNeeded()
			throws Exception {
		AppUser admin = existingUser(SystemRole.ADMIN);
		AppUser referrer = existingUser();
		AppUser friend = existingUser();
		long id = referral(referrer, friend, "EXPIRED", "not_activated", 20);

		approve(admin, id, null).andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("REWARDED"))
			.andExpect(jsonPath("$.referrerDays").value(0));
		assertThat(referralDays(friend.id())).isEqualTo(7);
		assertThat(referralDays(referrer.id())).isZero();
	}

	@Test
	void givenReferrerAtTheMonthlyCap_whenApproved_thenRefusedWithoutOverride_andPaysFriendOnlyWithOverride()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser referrer = eligibleReferrer();
		rewardedThisMonth(referrer, 10, 0);
		AppUser friend = existingUser();
		long id = referral(referrer, friend, "BLOCKED", "same_device", 2);

		approve(owner, id, null).andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("overrideCaps")));
		approve(owner, id, false).andExpect(status().isConflict());
		assertThat(column(id, "status")).isEqualTo("BLOCKED");
		assertThat(referralDays(friend.id())).isZero();
		assertThat(auditRows("referral.approve", "referral:" + id)).isZero();

		approve(owner, id, true).andExpect(status().isOk()).andExpect(jsonPath("$.referrerDays").value(0));
		assertThat(referralDays(friend.id())).isEqualTo(7);
		assertThat(referralDays(referrer.id())).isZero();
		assertThat(jdbc.queryForObject("select detail::text from audit_log where action = ? and target = ?",
				String.class, "referral.approve", "referral:" + id))
			.contains("\"overrideCaps\": true", "monthly_cap");
	}

	@Test
	void givenReferrerNearTheLifetimeCap_whenApprovedWithOverride_thenReferrerGetsWhatIsLeft() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser referrer = eligibleReferrer();
		jdbc.update("""
				insert into referral (referrer_id, referred_user_id, status, referrer_days, referred_days, rewarded_at)
				select ?, id, 'REWARDED', 7, 7, now() - interval '2 months' from app_user where id = ?
				""", referrer.id(), existingUser().id());
		for (int i = 0; i < 7; i++) {
			jdbc.update("""
					insert into referral (referrer_id, referred_user_id, status, referrer_days, referred_days, rewarded_at)
					values (?, ?, 'REWARDED', 7, 7, now() - interval '2 months')
					""", referrer.id(), existingUser().id());
		}
		long id = referral(referrer, existingUser(), "BLOCKED", "same_device", 2);

		mvc.perform(get("/api/admin/referrals/{id}/preview", id).with(signedInAs(owner)))
			.andExpect(jsonPath("$.referrerDays").value(4))
			.andExpect(jsonPath("$.limit").value("lifetime_cap"))
			.andExpect(jsonPath("$.capped").value(true));
		approve(owner, id, null).andExpect(status().isConflict());
		approve(owner, id, true).andExpect(status().isOk()).andExpect(jsonPath("$.referrerDays").value(4));
		assertThat(referralDays(referrer.id())).isEqualTo(4);
	}

	@Test
	void givenPendingReferral_whenBlocked_thenBlockedManual_audited_approveOfPendingRefused_andBlockIsIdempotent()
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long id = referral(existingUser(), existingUser(), "PENDING", null, 4);
		approve(owner, id, null).andExpect(status().isConflict());

		block(owner, id).andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("BLOCKED"))
			.andExpect(jsonPath("$.reason").value("manual"));
		block(owner, id).andExpect(status().isOk());
		assertThat(auditRows("referral.block", "referral:" + id)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select detail::text from audit_log where action = ? and target = ?",
				String.class, "referral.block", "referral:" + id))
			.contains("\"from\": \"PENDING\"", "\"to\": \"BLOCKED\"", "manual")
			.doesNotContain("@");
	}

	@Test
	void givenRewardedOrExpiredReferral_whenBlocked_thenRefused_andNothingChanges() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long rewarded = referral(existingUser(), existingUser(), "REWARDED", null, 5);
		long expired = referral(existingUser(), existingUser(), "EXPIRED", "not_activated", 20);

		block(owner, rewarded).andExpect(status().isConflict())
			.andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("already rewarded")));
		block(owner, expired).andExpect(status().isConflict());
		assertThat(column(rewarded, "status")).isEqualTo("REWARDED");
		assertThat(column(expired, "status")).isEqualTo("EXPIRED");
		assertThat(auditRows("referral.block", "referral:" + rewarded)).isZero();
	}

	@Test
	void givenMemberOrReadOnlyStaff_thenMemberIsDenied_andAnalyticsReadCanListButNotAct() throws Exception {
		long id = referral(existingUser(), existingUser(), "BLOCKED", "same_device", 1);
		AppUser member = existingUser();
		mvc.perform(get("/api/admin/referrals/list").with(signedInAs(member))).andExpect(status().isForbidden());
		approve(member, id, null).andExpect(status().isForbidden());
		block(member, id).andExpect(status().isForbidden());

		long roleId = jdbc.queryForObject("insert into role (key, name, rank) values (?, 'Viewer', 30) returning id",
				Long.class, "V_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace('-', '_'));
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'analytics.read')", roleId);
		AppUser viewer = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, viewer.id());
		mvc.perform(get("/api/admin/referrals/list?status=ALL").with(signedInAs(viewer))).andExpect(status().isOk());
		mvc.perform(get("/api/admin/referrals/{id}", id).with(signedInAs(viewer))).andExpect(status().isOk());
		approve(viewer, id, null).andExpect(status().isForbidden());
		block(viewer, id).andExpect(status().isForbidden());
		assertThat(column(id, "status")).isEqualTo("BLOCKED");
	}

	@Test
	void givenReferralTheActorIsPartOf_orOfAHigherRank_whenActing_thenForbidden() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long asReferrer = referral(owner, existingUser(), "BLOCKED", "same_device", 1);
		AppUser referrer = existingUser();
		long asFriend = referral(referrer, existingUser(SystemRole.OWNER), "PENDING", null, 1);
		approve(owner, asReferrer, true).andExpect(status().isForbidden());
		block(owner, asReferrer).andExpect(status().isForbidden());
		AppUser friendOwner = users.findById(
				jdbc.queryForObject("select referred_user_id from referral where id = ?", Long.class, asFriend))
			.orElseThrow();
		block(friendOwner, asFriend).andExpect(status().isForbidden());

		AppUser admin = existingUser(SystemRole.ADMIN);
		approve(admin, asReferrer, true).andExpect(status().isForbidden());
		assertThat(column(asReferrer, "status")).isEqualTo("BLOCKED");
		assertThat(column(asFriend, "status")).isEqualTo("PENDING");
		assertThat(referralDays(owner.id())).isZero();
	}

}
