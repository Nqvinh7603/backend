package com.vinhnq.api.admin.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/**
 * Numbered pages of the admin tables that had none or a cursor (audit, invites, vouchers, Pro view history): {@code page}
 * 0-based, {@code size}, {@code total} counted with the same filter as the rows. Inbox, activity and referrals have their
 * paging cases in their own tests.
 */
class AdminPagingTest extends IntegrationTestSupport {

	@ParameterizedTest
	@ValueSource(strings = { "audit", "invites", "vouchers", "views" })
	void givenMoreRowsThanASize_whenPagingByNumber_thenDisjointPages_andTotalMatchesTheFilter(String table)
			throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		AppUser member = existingUser();
		String path = seed(table, owner, member);

		String first = read(owner, path + "page=0&size=2");
		String second = read(owner, path + "page=1&size=2");
		long expected = jdbc.queryForObject(count(table), Long.class, countArgs(table, member));

		List<Object> firstIds = JsonPath.read(first, "$.items[*]" + key(table));
		List<Object> secondIds = JsonPath.read(second, "$.items[*]" + key(table));
		assertThat(firstIds).hasSize(2);
		assertThat(secondIds).isNotEmpty().doesNotContainAnyElementsOf(firstIds);
		for (String page : List.of(first, second)) {
			assertThat(((Number) JsonPath.read(page, "$.total")).longValue()).isEqualTo(expected);
			assertThat((Integer) JsonPath.read(page, "$.size")).isEqualTo(2);
		}
		assertThat((Integer) JsonPath.read(second, "$.page")).isEqualTo(1);
		mvc.perform(get("/api/admin/" + path + "size=1001").with(signedInAs(owner))).andExpect(status().isBadRequest());
	}

	/** At least three rows of the table; returns the path (with "?" or "&" ready for more parameters). */
	private String seed(String table, AppUser owner, AppUser member) {
		for (int i = 0; i < 3; i++) {
			switch (table) {
				case "audit" -> jdbc.update("insert into audit_log (actor_id, action, target) values (?, 'test.paging', ?)",
						owner.id(), "row:" + i);
				case "invites" -> jdbc.update("""
						insert into invite (id, email, role_id, token_hash, invited_by, expires_at)
						values (?, ?, (select id from role where key = 'MEMBER'), ?, ?, now() + interval '1 day')
						""", UUID.randomUUID(), "paging-" + UUID.randomUUID() + "@example.com",
						UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", ""),
						owner.id());
				case "vouchers" -> jdbc.update("insert into pro_voucher (code, percent_off) values (?, 10)",
						("P" + UUID.randomUUID().toString().replace("-", "")).substring(0, 12).toUpperCase());
				default -> jdbc.update("""
						insert into question_view (user_id, day, question, session_hash)
						values (?, current_date, ?, ?)
						""", member.id(), "java/paging-" + i, String.valueOf(i).repeat(64));
			}
		}
		return switch (table) {
			case "audit" -> "audit?";
			case "invites" -> "invites?status=pending&";
			case "vouchers" -> "pro/vouchers?";
			default -> "pro/users/" + member.id() + "/views?";
		};
	}

	private static String count(String table) {
		return switch (table) {
			case "audit" -> "select count(*) from audit_log";
			case "invites" -> "select count(*) from invite where accepted_at is null and revoked_at is null and expires_at > now()";
			case "vouchers" -> "select count(*) from pro_voucher";
			default -> "select count(*) from question_view where user_id = ?";
		};
	}

	private static Object[] countArgs(String table, AppUser member) {
		return table.equals("views") ? new Object[] { member.id() } : new Object[0];
	}

	private static String key(String table) {
		return switch (table) {
			case "vouchers" -> ".code";
			case "views" -> ".question";
			default -> ".id";
		};
	}

	private String read(AppUser actor, String path) throws Exception {
		return mvc.perform(get("/api/admin/" + path).with(signedInAs(actor)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

}
