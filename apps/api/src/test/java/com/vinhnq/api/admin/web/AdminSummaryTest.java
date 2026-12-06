package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.admin.application.AdminSummaryService;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class AdminSummaryTest extends IntegrationTestSupport {

	@Autowired
	AdminSummaryService summary;

	@BeforeEach
	void freshCounts() {
		summary.evict();
	}

	@Test
	void givenOpenAndAcknowledgedAlerts_whenListingAll_thenOpenPinnedThenNewestFirst() throws Exception {
		AppUser holder = existingUser();
		AppUser admin = existingUser(SystemRole.ADMIN);
		long open = jdbc.queryForObject("insert into pro_alert (user_id, kind, day) values (?, 'BURST', current_date) returning id",
				Long.class, holder.id());
		long acked = jdbc.queryForObject("insert into pro_alert (user_id, kind, day, acknowledged_at) values (?, 'LIMIT_HIT', current_date, now()) returning id",
				Long.class, holder.id());

		java.util.List<Long> ids = new java.util.ArrayList<>();
		java.util.List<Boolean> openFlags = new java.util.ArrayList<>();
		String cursor = null;
		int pages = 0;
		do {
			String body = mvc.perform(get("/api/admin/pro/alerts").param("status", "ALL")
				.param("cursor", cursor == null ? "" : cursor)
				.with(signedInAs(admin))).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
			java.util.List<Number> pageIds = JsonPath.read(body, "$.items[*].id");
			pageIds.forEach(id -> ids.add(id.longValue()));
			java.util.List<Object> ackedAt = JsonPath.read(body, "$.items[*].acknowledgedAt");
			ackedAt.forEach(at -> openFlags.add(at == null));
			cursor = JsonPath.read(body, "$.nextCursor");
			pages++;
		}
		while (cursor != null && pages < 500);

		assertThat(ids).doesNotHaveDuplicates().contains(open, acked);
		assertThat(ids.indexOf(open)).isLessThan(ids.indexOf(acked));
		int firstAcked = openFlags.indexOf(false);
		assertThat(firstAcked == -1 || !openFlags.subList(firstAcked, openFlags.size()).contains(true)).isTrue();
		mvc.perform(get("/api/admin/pro/alerts").param("status", "ALL").param("cursor", "7:1").with(signedInAs(admin)))
			.andExpect(status().isBadRequest());
	}

	@Test
	void givenOwner_whenGettingSummary_thenEveryNumberIsPresent() throws Exception {
		mvc.perform(get("/api/admin/summary").with(signedInAs(existingUser(SystemRole.OWNER))))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "no-store"))
			.andExpect(jsonPath("$.paymentsClaimed").isNumber())
			.andExpect(jsonPath("$.proRequestsPending").isNumber())
			.andExpect(jsonPath("$.commentsReported").isNumber())
			.andExpect(jsonPath("$.alertsOpen").isNumber())
			.andExpect(jsonPath("$.contributionsPending").isNumber())
			.andExpect(jsonPath("$.usersTotal").isNumber())
			.andExpect(jsonPath("$.usersNew7d").isNumber())
			.andExpect(jsonPath("$.proActive").isNumber())
			.andExpect(jsonPath("$.revenueMonthVnd").isNumber());
	}

	@Test
	void givenOpenAlertAndPendingRequest_whenGettingSummary_thenCountedOnce_andCachedUntilEvicted() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long alerts = number(owner, "$.alertsOpen");
		long requests = number(owner, "$.proRequestsPending");
		summary.evict();

		AppUser member = existingUser();
		jdbc.update("insert into pro_alert (user_id, kind, day) values (?, 'BURST', current_date)", member.id());
		jdbc.update("insert into pro_alert (user_id, kind, day, acknowledged_at) values (?, 'LIMIT_HIT', current_date, now())",
				member.id());
		jdbc.update("insert into pro_request (user_id) values (?)", member.id());

		assertThat(number(owner, "$.alertsOpen")).isEqualTo(alerts + 1);
		assertThat(number(owner, "$.proRequestsPending")).isEqualTo(requests + 1);

		// Within the TTL a new row does not show yet; after an evict it does.
		jdbc.update("insert into pro_alert (user_id, kind, day) values (?, 'MULTI_COUNTRY', current_date)", member.id());
		assertThat(number(owner, "$.alertsOpen")).isEqualTo(alerts + 1);
		summary.evict();
		assertThat(number(owner, "$.alertsOpen")).isEqualTo(alerts + 2);
	}

	@Test
	void givenNewUser_whenGettingSummary_thenCountedInTotalAndLastSevenDays() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		long total = number(owner, "$.usersTotal");
		long recent = number(owner, "$.usersNew7d");
		summary.evict();
		existingUser();
		AppUser old = existingUser();
		jdbc.update("update app_user set created_at = now() - interval '30 days' where id = ?", old.id());

		assertThat(number(owner, "$.usersTotal")).isEqualTo(total + 2);
		assertThat(number(owner, "$.usersNew7d")).isEqualTo(recent + 1);
	}

	@Test
	void givenOnlyCommentsModerate_whenGettingSummary_thenOnlyReportedCommentsIsShown() throws Exception {
		long roleId = jdbc.queryForObject("insert into role (key, name, rank) values (?, 'Moderator', 30) returning id",
				Long.class, "M_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase().replace('-', '_'));
		jdbc.update("insert into role_permission (role_id, permission_key) values (?, 'comments.moderate')", roleId);
		AppUser moderator = existingUser();
		jdbc.update("update app_user set role_id = ? where id = ?", roleId, moderator.id());

		mvc.perform(get("/api/admin/summary").with(signedInAs(moderator)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.commentsReported").isNumber())
			.andExpect(jsonPath("$.paymentsClaimed").isEmpty())
			.andExpect(jsonPath("$.alertsOpen").isEmpty())
			.andExpect(jsonPath("$.contributionsPending").isEmpty())
			.andExpect(jsonPath("$.usersTotal").isEmpty())
			.andExpect(jsonPath("$.revenueMonthVnd").isEmpty());
	}

	@Test
	void givenMemberOrGuest_whenGettingSummary_thenDenied() throws Exception {
		mvc.perform(get("/api/admin/summary").with(signedInAs(existingUser()))).andExpect(status().isForbidden());
		mvc.perform(get("/api/admin/summary")).andExpect(status().isUnauthorized());
	}

	private long number(AppUser user, String path) throws Exception {
		String body = mvc.perform(get("/api/admin/summary").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return ((Number) JsonPath.read(body, path)).longValue();
	}

}
