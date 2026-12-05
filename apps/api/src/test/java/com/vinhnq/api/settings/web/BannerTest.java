package com.vinhnq.api.settings.web;

import static org.assertj.core.api.Assertions.assertThat;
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
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** The site banner: admin CRUD (settings.manage), one active at a time, and the public cached read. */
class BannerTest extends IntegrationTestSupport {

	private AppUser admin;

	/** The banner is global: every test starts and ends with none. */
	@BeforeEach
	@AfterEach
	void noBanner() {
		jdbc.update("delete from site_banner");
		clearCaches();
		admin = existingUser(SystemRole.ADMIN);
	}

	@Test
	void givenNoBanner_whenGuestReads_then204Cacheable() throws Exception {
		mvc.perform(get("/api/banner"))
			.andExpect(status().isNoContent())
			.andExpect(header().string("Cache-Control", "max-age=60, public"));
	}

	@Test
	void givenActiveBanner_whenGuestReads_thenBothLanguagesAndTheRelativeLink() throws Exception {
		long id = create("{\"textVi\":\"Tết: giảm 20% Pro\",\"textEn\":\"Tet: 20% off Pro\","
				+ "\"link\":\"/me/pro/?voucher=TET20\",\"active\":true}").andExpect(status().isCreated())
			.andExpect(jsonPath("$.active").value(true))
			.andReturn()
			.getResponse()
			.getContentAsString()
			.transform(body -> ((Number) JsonPath.read(body, "$.id")).longValue());

		mvc.perform(get("/api/banner"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.id").value(id))
			.andExpect(jsonPath("$.textVi").value("Tết: giảm 20% Pro"))
			.andExpect(jsonPath("$.textEn").value("Tet: 20% off Pro"))
			.andExpect(jsonPath("$.link").value("/me/pro/?voucher=TET20"))
			.andExpect(jsonPath("$.active").doesNotExist());
		assertThat(auditRows("banner.create", "site_banner:" + id)).isEqualTo(1);
	}

	@Test
	void givenSecondActiveBanner_whenSaved_thenTheFirstTurnsOff_andEditsAndDeletesShowAtOnce() throws Exception {
		long first = id(create(body("Một", null, null, true)));
		long second = id(create(body("Hai", null, null, true)));

		assertThat(jdbc.queryForList("select id from site_banner where active", Long.class)).containsExactly(second);
		mvc.perform(get("/api/banner")).andExpect(jsonPath("$.id").value(second));

		mvc.perform(put("/api/admin/banners/" + first).with(signedInAs(admin)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body("Một sửa", null, null, true))).andExpect(status().isOk()).andExpect(jsonPath("$.textVi").value("Một sửa"));
		mvc.perform(get("/api/banner")).andExpect(jsonPath("$.id").value(first)).andExpect(jsonPath("$.textVi").value("Một sửa"));
		assertThat(jdbc.queryForList("select id from site_banner where active", Long.class)).containsExactly(first);

		mvc.perform(delete("/api/admin/banners/" + first).with(signedInAs(admin)).with(xsrf()))
			.andExpect(status().isNoContent());
		mvc.perform(get("/api/banner")).andExpect(status().isNoContent());
		mvc.perform(get("/api/admin/banners").with(signedInAs(admin)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(1))
			.andExpect(jsonPath("$[0].id").value(second))
			.andExpect(jsonPath("$[0].active").value(false));
		mvc.perform(delete("/api/admin/banners/" + first).with(signedInAs(admin)).with(xsrf()))
			.andExpect(status().isNotFound());
	}

	@Test
	void givenTimeWindow_whenOutsideIt_thenNothingShows() throws Exception {
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		create(body("Sắp tới", now.plusSeconds(3600), null, true)).andExpect(status().isCreated());
		mvc.perform(get("/api/banner")).andExpect(status().isNoContent());
		jdbc.update("delete from site_banner");
		clearCaches();
		create(body("Đã qua", now.minusSeconds(7200), now.minusSeconds(3600), true)).andExpect(status().isCreated());
		mvc.perform(get("/api/banner")).andExpect(status().isNoContent());
		create(body("Tắt", null, null, false)).andExpect(status().isCreated());
		mvc.perform(get("/api/banner")).andExpect(status().isNoContent());
	}

	@Test
	void givenBadInput_whenSaving_then400_andOnlyRelativeLinks() throws Exception {
		for (String link : new String[] { "https://evil.example", "//evil.example", "/\\\\evil.example", "me/pro",
				"/a b", "javascript:alert(1)" }) {
			create("{\"textVi\":\"x\",\"textEn\":\"x\",\"link\":\"" + link + "\",\"active\":true}")
				.andExpect(status().isBadRequest());
		}
		create("{\"textVi\":\"\",\"textEn\":\"x\",\"active\":true}").andExpect(status().isBadRequest());
		create("{\"textVi\":\"x\",\"textEn\":\"x\"}").andExpect(status().isBadRequest());
		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		create(body("x", now, now.minusSeconds(60), true)).andExpect(status().isBadRequest());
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
				.content(body("x", null, null, true))).andExpect(status().isForbidden());
			mvc.perform(delete("/api/admin/banners/1").with(signedInAs(user)).with(xsrf()))
				.andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/admin/banners")).andExpect(status().isUnauthorized());
		assertThat(jdbc.queryForObject("select count(*) from site_banner", Long.class)).isZero();
	}

	private ResultActions create(String json) throws Exception {
		return mvc.perform(post("/api/admin/banners").with(signedInAs(admin)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private static long id(ResultActions result) throws Exception {
		return ((Number) JsonPath.read(result.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),
				"$.id")).longValue();
	}

	private static String body(String text, Instant startsAt, Instant endsAt, boolean active) {
		return "{\"textVi\":\"" + text + "\",\"textEn\":\"" + text + "\",\"startsAt\":"
				+ (startsAt == null ? "null" : "\"" + startsAt + "\"") + ",\"endsAt\":"
				+ (endsAt == null ? "null" : "\"" + endsAt + "\"") + ",\"active\":" + active + "}";
	}

}
