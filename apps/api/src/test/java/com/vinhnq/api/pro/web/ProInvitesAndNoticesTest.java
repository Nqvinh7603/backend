package com.vinhnq.api.pro.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.invite.application.InviteService;
import com.vinhnq.api.invite.domain.Invite;
import com.vinhnq.api.pro.application.ProNotices;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.shared.domain.VnDay;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Invites carrying Pro, and the "Pro ends in 7 days" notice. */
class ProInvitesAndNoticesTest extends ProSupport {

	@Autowired
	InviteService invites;

	@Autowired
	ProNotices notices;

	@Test
	void givenProInvite_whenAccepted_thenInviteEntitlementForThoseDays() throws Exception {
		String email = uniqueEmail();
		String body = postJson(admin(), "/api/admin/invites",
				"{\"email\":\"" + email + "\",\"role\":\"MEMBER\",\"pro\":true,\"proDays\":30}")
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.pro").value(true))
			.andExpect(jsonPath("$.proDays").value(30))
			.andReturn()
			.getResponse()
			.getContentAsString();
		Invite invite = invites.findPendingForEmail(email).orElseThrow();
		assertThat(invite.id()).isEqualTo(UUID.fromString(JsonPath.read(body, "$.id")));
		AppUser user = users.upsert(google(email));
		invites.accept(invite, user);

		getAs(user, "/api/me").andExpect(jsonPath("$.tier").value("PRO")).andExpect(jsonPath("$.proSource").value("INVITE"));
		Instant end = Instant.parse(read(getAs(user, "/api/me"), "$.proExpiresAt"));
		assertThat(end).isBetween(Instant.now().plus(Duration.ofDays(29)), Instant.now().plus(Duration.ofDays(31)));
		mvc.perform(get("/api/admin/invites").with(signedInAs(admin()))).andExpect(status().isOk());
	}

	@Test
	void givenInviterWithoutMembersApprove_whenInvitingWithPro_then403() throws Exception {
		long roleId = jdbc.queryForObject("insert into role (key, name, rank) values (?, 'Inviter', 30) returning id",
				Long.class, "I_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace('-', '_'));
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'invites.manage')", roleId);
		AppUser inviter = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, inviter.id());
		postJson(inviter, "/api/admin/invites", "{\"email\":\"" + uniqueEmail() + "\",\"role\":\"MEMBER\",\"pro\":true}")
			.andExpect(status().isForbidden());
		postJson(inviter, "/api/admin/invites", "{\"email\":\"" + uniqueEmail() + "\",\"role\":\"MEMBER\"}")
			.andExpect(status().isCreated());
	}

	@Test
	void givenProEndingInFiveDays_whenNoticesRun_thenOneMailOnce_andNoneWhenARenewalFollows() {
		AppUser ending = existingUser();
		grant(ending, Instant.now().plus(Duration.ofDays(5)));
		AppUser renewed = existingUser();
		grant(renewed, Instant.now().plus(Duration.ofDays(5)));
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) select user_id, 'PAYMENT', expires_at, expires_at + interval '90 days' from entitlement where user_id = ?", renewed.id());

		// Both are month-long periods: 7 days' notice.
		jdbc.update("update entitlement set starts_at = starts_at - interval '30 days' where user_id in (?, ?)",
				ending.id(), renewed.id());
		notices.sendExpiring();
		deliverMail();
		assertThat(mailbox.sentTo(ending.email())).hasSize(1);
		assertThat(mailbox.sentTo(ending.email()).getFirst().subject()).contains("hết hạn");
		assertThat(mailbox.sentTo(renewed.email())).isEmpty();
		notices.sendExpiring();
		deliverMail();
		assertThat(mailbox.sentTo(ending.email())).hasSize(1);
	}

	@Test
	void givenMaxEndingInFiveDays_whenNoticesRun_thenMailAndBellAboutMax_evenWhenProGoesOn() {
		AppUser both = existingUser();
		AppUser only = existingUser();
		for (AppUser user : java.util.List.of(both, only)) {
			jdbc.update("insert into entitlement (user_id, source, plan, starts_at, expires_at) values "
					+ "(?, 'PAYMENT', 'MAX', now() - interval '30 days', now() + interval '5 days')", user.id());
		}
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) select user_id, 'PAYMENT', expires_at, "
				+ "expires_at + interval '60 days' from entitlement where user_id = ?", both.id());

		notices.sendExpiring();
		notices.sendExpiring();
		deliverMail();
		awaitEvents();

		for (AppUser user : java.util.List.of(both, only)) {
			assertThat(mailbox.sentTo(user.email())).singleElement()
				.satisfies(mail -> assertThat(mail.subject()).contains("Pro Max", "hết hạn"));
			assertThat(jdbc.queryForObject("select href from notification where user_id = ? and kind = 'pro_expiring'",
					String.class, user.id()))
				.contains("/me/pro/?plan=MAX_3M");
		}
		assertThat(mailbox.sentTo(both.email()).getFirst().text()).contains("phần Pro còn lại của bạn chạy tiếp");
		assertThat(mailbox.sentTo(only.email()).getFirst().text()).contains("trở về thành viên thường");
	}

	@Test
	void givenSevenDayGift_whenNoticesRunEveryMorning_thenOneMailAboutTwoDaysBeforeTheEnd_linkedToRenew() {
		Instant start = VnDay.startOf(VnDay.of(Instant.now()));
		AppUser gift = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'GIFT', ?, ?)", gift.id(),
				java.sql.Timestamp.from(start), java.sql.Timestamp.from(start.plus(Duration.ofDays(7))));
		AppUser month = existingUser();
		jdbc.update("insert into entitlement (user_id, source, starts_at, expires_at) values (?, 'PAYMENT', ?, ?)",
				month.id(), java.sql.Timestamp.from(start.minus(Duration.ofDays(22))),
				java.sql.Timestamp.from(start.plus(Duration.ofDays(8))));

		java.util.List<Integer> giftDays = new java.util.ArrayList<>();
		java.util.List<Integer> monthDays = new java.util.ArrayList<>();
		for (int day = 0; day <= 7; day++) {
			int giftBefore = expiringMails(gift);
			int monthBefore = expiringMails(month);
			notices.sendExpiring(start.plus(Duration.ofHours(9)).plus(Duration.ofDays(day))); // 9:00
			if (expiringMails(gift) > giftBefore) {
				giftDays.add(day);
			}
			if (expiringMails(month) > monthBefore) {
				monthDays.add(day);
			}
		}

		assertThat(giftDays).as("39 hours before the end; the morning before it is still too early").containsExactly(5);
		assertThat(monthDays).as("7 days before").containsExactly(1);
		assertThat(jdbc.queryForObject("select text_body from mail_outbox where kind = 'pro_expiring' and recipient = ?",
				String.class, gift.email())).contains("/me/pro/?plan=PRO_3M");
	}

	private int expiringMails(AppUser user) {
		return jdbc.queryForObject("select count(*) from mail_outbox where kind = 'pro_expiring' and recipient = ?",
				Integer.class, user.email());
	}

	@Test
	void givenAdmin_thenGuardRefusesMembers() {
		AppUser member = existingUser(SystemRole.MEMBER);
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> access.requirePro(member.id()))
			.hasMessageContaining("Pro");
		assertThat(access.requirePro(proUser().id()).isPro()).isTrue();
		assertThat(access.requirePro(admin().id()).bypass()).isTrue();
	}

	@Autowired
	com.vinhnq.api.pro.application.ProAccess access;

}
