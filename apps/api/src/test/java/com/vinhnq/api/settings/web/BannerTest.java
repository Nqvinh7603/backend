package com.vinhnq.api.settings.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.settings.domain.BannerAudience;
import com.vinhnq.api.user.domain.AppUser;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The site banners: admin CRUD (settings.manage), one active banner per audience at a time (overlapping windows only),
 * the public cached read with audiences, and the tier the web picks a banner by (/api/me tier + max).
 */
class BannerTest extends IntegrationTestSupport {

	private AppUser admin;

	/** Banners are global: every test starts and ends with none. */
	@BeforeEach
	@AfterEach
	void noBanner() {
		jdbc.update("delete from site_banner");
		clearCaches();
		admin = existingUser(SystemRole.ADMIN);
	}

	@Test
	void givenNoBanner_whenGuestReads_thenEmptyListAndLegacy204_bothCacheable() throws Exception {
		mvc.perform(get("/api/banners"))
			.andExpect(status().isOk())
			.andExpect(header().string("Cache-Control", "max-age=60, public"))
			.andExpect(jsonPath("$.banners.length()").value(0));
		mvc.perform(get("/api/banner"))
			.andExpect(status().isNoContent())
			.andExpect(header().string("Cache-Control", "max-age=60, public"));
	}

	@Test
	void givenRowWrittenWithoutAudiences_whenRead_thenItTargetsEveryone() throws Exception {
		// Given a row as V22 / an older API writes it (no audiences column in the insert)
		jdbc.update("insert into site_banner (text_vi, text_en, active) values ('Cũ', 'Old', true)");
		clearCaches();
		// Then the V67 default is all four audiences, and a save without audiences keeps everyone too
		assertThat(jdbc.queryForObject("select array_to_string(audiences, ',') from site_banner", String.class))
			.isEqualTo("GUEST,FREE,PRO,MAX");
		mvc.perform(get("/api/banners")).andExpect(jsonPath("$.banners[0].audiences").value(org.hamcrest.Matchers
			.contains("GUEST", "FREE", "PRO", "MAX")));
		create(body("Mới", null, null, false, null)).andExpect(status().isCreated())
			.andExpect(jsonPath("$.audiences.length()").value(4));
	}

	@Test
	void givenOneBannerPerAudience_whenGuestReads_thenAllWithAudiencesInOnePayload_andLegacyReadIsTheGuestOne()
			throws Exception {
		long guests = id(create(body("Khách", null, null, true, "[\"GUEST\"]")));
		long free = id(create(body("RAMAT 39k", null, null, true, "[\"FREE\"]")));
		long pro = id(create(body("Lên Max", null, null, true, "[\"PRO\"]")));
		long max = id(create(body("Cảm ơn Max", null, null, true, "[\"MAX\"]")));

		mvc.perform(get("/api/banners"))
			.andExpect(jsonPath("$.banners.length()").value(4))
			.andExpect(jsonPath("$.banners[0].id").value(guests))
			.andExpect(jsonPath("$.banners[0].audiences").value(org.hamcrest.Matchers.contains("GUEST")))
			.andExpect(jsonPath("$.banners[1].id").value(free))
			.andExpect(jsonPath("$.banners[2].id").value(pro))
			.andExpect(jsonPath("$.banners[3].id").value(max))
			.andExpect(jsonPath("$.banners[0].active").doesNotExist());
		mvc.perform(get("/api/banner")).andExpect(jsonPath("$.id").value(guests));
		assertThat(auditRows("banner.create", "site_banner:" + free)).isEqualTo(1);
	}

	@Test
	void givenActiveBannerForGuestsAndFree_whenAnotherActiveTargetsFreeInAnOverlappingWindow_then409NamingIt()
			throws Exception {
		long first = id(create(body("RAMAT", null, null, true, "[\"GUEST\",\"FREE\"]")));

		create(body("Trùng", null, null, true, "[\"FREE\",\"PRO\"]")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.error").value("banner_audience_conflict"))
			.andExpect(jsonPath("$.conflictId").value(first))
			.andExpect(jsonPath("$.audience").value("FREE"))
			.andExpect(jsonPath("$.detail").value(containsString("#" + first)))
			.andExpect(jsonPath("$.detail").value(containsString("thành viên chưa có Pro")))
			.andExpect(jsonPath("$.detail").value(containsString("free members")));
		assertThat(jdbc.queryForObject("select count(*) from site_banner", Long.class)).isEqualTo(1);

		// Disjoint audiences: fine, both on
		create(body("Pro/Max", null, null, true, "[\"PRO\",\"MAX\"]")).andExpect(status().isCreated());
		// Saved off: fine; turning it on later is the same check
		long off = id(create(body("Để sau", null, null, false, "[\"FREE\"]")));
		update(off, body("Để sau", null, null, true, "[\"FREE\"]")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.conflictId").value(first));
		// Editing the active banner itself never clashes with itself
		update(first, body("RAMAT sửa", null, null, true, "[\"GUEST\",\"FREE\"]")).andExpect(status().isOk());
		assertThat(jdbc.queryForList("select id from site_banner where active order by id", Long.class)).hasSize(2)
			.contains(first);
	}

	@Test
	void givenActiveBannerWithAWindow_whenAnotherForTheSameAudienceRunsOutsideIt_thenAllowed_andOverlapIs409()
			throws Exception {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		Instant end = now.plus(Duration.ofDays(3));
		id(create(body("Tuần này", null, end, true, "[\"FREE\"]")));

		// Starts exactly when the first ends: windows touch, do not overlap
		create(body("Tuần sau", end, end.plus(Duration.ofDays(7)), true, "[\"FREE\"]")).andExpect(status().isCreated());
		// Open-ended start overlaps the running one
		create(body("Mãi mãi", null, null, true, "[\"FREE\"]")).andExpect(status().isConflict());
		// Starts inside the second window
		create(body("Chen giữa", end.plus(Duration.ofDays(2)), null, true, "[\"FREE\"]"))
			.andExpect(status().isConflict());

		// Only the one showing now reaches the public read
		mvc.perform(get("/api/banners"))
			.andExpect(jsonPath("$.banners.length()").value(1))
			.andExpect(jsonPath("$.banners[0].textVi").value("Tuần này"));
	}

	@Test
	void givenBanners_whenEditedAndDeleted_thenThePublicReadChangesAtOnce() throws Exception {
		long first = id(create(body("Một", null, null, true, null)));
		mvc.perform(get("/api/banners")).andExpect(jsonPath("$.banners[0].id").value(first));

		update(first, body("Một sửa", null, null, true, "[\"MAX\"]")).andExpect(status().isOk())
			.andExpect(jsonPath("$.textVi").value("Một sửa"))
			.andExpect(jsonPath("$.audiences").value(org.hamcrest.Matchers.contains("MAX")));
		mvc.perform(get("/api/banners")).andExpect(jsonPath("$.banners[0].textVi").value("Một sửa"));
		mvc.perform(get("/api/banner")).andExpect(status().isNoContent());

		mvc.perform(delete("/api/admin/banners/" + first).with(signedInAs(admin)).with(xsrf()))
			.andExpect(status().isNoContent());
		mvc.perform(get("/api/banners")).andExpect(jsonPath("$.banners.length()").value(0));
		mvc.perform(delete("/api/admin/banners/" + first).with(signedInAs(admin)).with(xsrf()))
			.andExpect(status().isNotFound());
	}

	@Test
	void givenTimeWindow_whenOutsideIt_thenNothingShows() throws Exception {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		create(body("Sắp tới", now.plusSeconds(3600), null, true, null)).andExpect(status().isCreated());
		mvc.perform(get("/api/banners")).andExpect(jsonPath("$.banners.length()").value(0));
		jdbc.update("delete from site_banner");
		clearCaches();
		create(body("Đã qua", now.minusSeconds(7200), now.minusSeconds(3600), true, null))
			.andExpect(status().isCreated());
		create(body("Tắt", null, null, false, null)).andExpect(status().isCreated());
		mvc.perform(get("/api/banners")).andExpect(jsonPath("$.banners.length()").value(0));
	}

	@Test
	void givenBadInput_whenSaving_then400_andOnlyRelativeLinksAndKnownAudiences() throws Exception {
		for (String link : new String[] { "https://evil.example", "//evil.example", "/\\\\evil.example", "me/pro",
				"/a b", "javascript:alert(1)" }) {
			create("{\"textVi\":\"x\",\"textEn\":\"x\",\"link\":\"" + link + "\",\"active\":true}")
				.andExpect(status().isBadRequest());
		}
		create("{\"textVi\":\"\",\"textEn\":\"x\",\"active\":true}").andExpect(status().isBadRequest());
		create("{\"textVi\":\"x\",\"textEn\":\"x\"}").andExpect(status().isBadRequest());
		create(body("x", null, null, false, "[\"STAFF\"]")).andExpect(status().isBadRequest());
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		create(body("x", now, now.minusSeconds(60), true, null)).andExpect(status().isBadRequest());
		create("{\"textVi\":\"x\",\"textEn\":\"x\",\"link\":\"/\",\"active\":false}").andExpect(status().isCreated());
		assertThat(jdbc.queryForObject("select count(*) from site_banner", Long.class)).isEqualTo(1);
	}

	@Test
	void givenNoSettingsPermission_whenCallingAdminEndpoints_then403_andGuests401() throws Exception {
		for (SystemRole role : new SystemRole[] { SystemRole.MEMBER, SystemRole.EDITOR }) {
			AppUser user = existingUser(role);
			mvc.perform(get("/api/admin/banners").with(signedInAs(user))).andExpect(status().isForbidden());
			mvc.perform(post("/api/admin/banners").with(signedInAs(user)).with(xsrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content(body("x", null, null, true, null))).andExpect(status().isForbidden());
			mvc.perform(delete("/api/admin/banners/1").with(signedInAs(user)).with(xsrf()))
				.andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/admin/banners")).andExpect(status().isUnauthorized());
		assertThat(jdbc.queryForObject("select count(*) from site_banner", Long.class)).isZero();
	}

	/** The web turns /api/me (tier + max) into the audience; guests have no session (/api/me is 401). */
	@Test
	void givenEachKindOfViewer_whenReadingMe_thenTierAndMaxGiveTheirAudience() throws Exception {
		Instant now = Instant.now();
		AppUser free = existingUser();
		AppUser pro = withEntitlement("PRO", now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(30)));
		AppUser max = withEntitlement("MAX", now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(30)));
		AppUser lifetimePro = withEntitlement("PRO", now.minus(Duration.ofDays(1)), null);
		AppUser lifetimeMax = withEntitlement("MAX", now.minus(Duration.ofDays(1)), null);
		AppUser expired = withEntitlement("PRO", now.minus(Duration.ofDays(40)), now.minus(Duration.ofDays(10)));

		mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
		assertThat(audienceOf(free)).isEqualTo(BannerAudience.FREE);
		assertThat(audienceOf(pro)).isEqualTo(BannerAudience.PRO);
		assertThat(audienceOf(max)).isEqualTo(BannerAudience.MAX);
		assertThat(audienceOf(lifetimePro)).isEqualTo(BannerAudience.PRO);
		assertThat(audienceOf(lifetimeMax)).isEqualTo(BannerAudience.MAX);
		assertThat(audienceOf(expired)).isEqualTo(BannerAudience.FREE);
	}

	private AppUser withEntitlement(String plan, Instant startsAt, Instant expiresAt) {
		AppUser user = existingUser();
		jdbc.update("insert into entitlement (user_id, plan, source, starts_at, expires_at) values (?, ?, 'MANUAL', ?, ?)",
				user.id(), plan, Timestamp.from(startsAt), expiresAt == null ? null : Timestamp.from(expiresAt));
		return user;
	}

	private BannerAudience audienceOf(AppUser user) throws Exception {
		String me = mvc.perform(get("/api/me").with(signedInAs(user)))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		boolean pro = "PRO".equals(JsonPath.read(me, "$.tier"));
		boolean max = JsonPath.read(me, "$.max");
		return BannerAudience.of(true, pro, max);
	}

	@Test
	void givenAudienceInputs_whenNormalized_thenSortedDistinct_andEmptyMeansEveryone() {
		assertThat(BannerAudience.normalize(null)).isEqualTo(BannerAudience.ALL);
		assertThat(BannerAudience.normalize(List.of())).isEqualTo(BannerAudience.ALL);
		assertThat(BannerAudience.normalize(List.of(BannerAudience.MAX, BannerAudience.GUEST, BannerAudience.MAX)))
			.containsExactly(BannerAudience.GUEST, BannerAudience.MAX);
		assertThat(BannerAudience.of(false, true, true)).isEqualTo(BannerAudience.GUEST);
	}

	private ResultActions create(String json) throws Exception {
		return mvc.perform(post("/api/admin/banners").with(signedInAs(admin)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions update(long id, String json) throws Exception {
		return mvc.perform(put("/api/admin/banners/" + id).with(signedInAs(admin)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private static long id(ResultActions result) throws Exception {
		return ((Number) JsonPath.read(result.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),
				"$.id")).longValue();
	}

	private static String body(String text, Instant startsAt, Instant endsAt, boolean active, String audiences) {
		return "{\"textVi\":\"" + text + "\",\"textEn\":\"" + text + "\",\"startsAt\":"
				+ (startsAt == null ? "null" : "\"" + startsAt + "\"") + ",\"endsAt\":"
				+ (endsAt == null ? "null" : "\"" + endsAt + "\"") + ",\"active\":" + active + ",\"audiences\":"
				+ (audiences == null ? "null" : audiences) + "}";
	}

}
