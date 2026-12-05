package com.vinhnq.api.content.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import com.vinhnq.api.user.domain.AppUser;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** Access (free | pro | pro_only) of questions and posts: frontmatter in the catalog, admin override, snapshot for the web proxy. */
class ContentAccessTest extends IntegrationTestSupport {

	private static final String TOKEN = "test-content-token";

	private String free;

	private String plain;

	private String post;

	@BeforeEach
	void catalog() throws Exception {
		jdbc.update("delete from cdn_purge");
		String run = UUID.randomUUID().toString().substring(0, 6);
		free = "free-q-" + run;
		plain = "plain-q-" + run;
		post = "post-" + run;
		String items = String.join(",", question(free, "\"free\""), question(plain, "null"),
				"{\"type\":\"post\",\"slug\":\"" + post + "\",\"titleVi\":\"Bài " + run
						+ "\",\"group\":\"java-basics\",\"groupLabel\":\"Java\",\"date\":\"2026-01-01T00:00:00Z\",\"featured\":false,\"access\":\"free\"}");
		mvc.perform(put("/api/internal/content/catalog").header("X-Content-Token", TOKEN)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"hash\":\"" + UUID.randomUUID() + "\",\"items\":[" + items + "]}")).andExpect(status().isOk());
	}

	private static String question(String slug, String access) {
		return "{\"type\":\"question\",\"slug\":\"" + slug + "\",\"titleVi\":\"Câu " + slug
				+ "\",\"group\":\"jvm\",\"groupLabel\":\"JVM\",\"featured\":false,\"access\":" + access + "}";
	}

	private ResultActions change(AppUser actor, String json) throws Exception {
		return mvc.perform(put("/api/admin/content/status").with(signedInAs(actor)).with(xsrf())
			.contentType(MediaType.APPLICATION_JSON).content(json));
	}

	@Test
	void givenCatalog_thenRowsShowFrontmatterAndEffectiveAccess_defaultPro_postsNone_andFilterWorks() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String run = free.substring(free.lastIndexOf('-'));
		String body = mvc.perform(get("/api/admin/content?query=" + run).with(signedInAs(owner)))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.slug == '" + free + "')].effectiveAccess")).containsExactly("free");
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.slug == '" + free + "')].fmAccess")).containsExactly("free");
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.slug == '" + plain + "')].effectiveAccess")).containsExactly("pro");
		assertThat(JsonPath.<List<String>>read(body, "$.items[?(@.slug == '" + post + "')].effectiveAccess")).containsExactly("free");

		mvc.perform(get("/api/admin/content?access=pro&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].slug").value(plain));
		mvc.perform(get("/api/admin/content?type=question&access=free&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].slug").value(free));
		mvc.perform(get("/api/admin/content?access=gold").with(signedInAs(owner))).andExpect(status().isBadRequest());
	}

	@Test
	void givenOverride_thenSnapshotCarriesAccess_versionMoves_auditAndPurge_andInheritClears() throws Exception {
		AppUser owner = existingUser(SystemRole.OWNER);
		String before = version();
		change(owner, "{\"items\":[{\"type\":\"question\",\"slug\":\"" + plain + "\"}],\"lang\":\"*\",\"access\":\"free\"}")
			.andExpect(status().isOk());
		assertThat(version()).isNotEqualTo(before);
		String snapshot = snapshot();
		assertThat(JsonPath.<List<String>>read(snapshot, "$.items[?(@.slug == '" + plain + "')].access")).containsExactly("free");
		assertThat(auditRows("content.status.set", "question:" + plain)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from cdn_purge", Integer.class)).isPositive();
		mvc.perform(get("/api/admin/content/item?type=question&slug=" + plain).with(signedInAs(owner)))
			.andExpect(jsonPath("$.access").value("free")).andExpect(jsonPath("$.effectiveAccess").value("free"));

		change(owner, "{\"items\":[{\"type\":\"question\",\"slug\":\"" + plain + "\"}],\"lang\":\"*\",\"access\":\"inherit\"}")
			.andExpect(status().isOk());
		assertThat(JsonPath.<List<Object>>read(snapshot(), "$.items[?(@.slug == '" + plain + "')]")).isEmpty();

		// Posts have an access level too (05/12/2026), and pro_only is the third value.
		change(owner, "{\"items\":[{\"type\":\"post\",\"slug\":\"" + post + "\"}],\"lang\":\"*\",\"access\":\"pro_only\"}")
			.andExpect(status().isOk());
		assertThat(JsonPath.<List<String>>read(snapshot(), "$.items[?(@.slug == '" + post + "')].access")).containsExactly("pro_only");
		String run = free.substring(free.lastIndexOf('-'));
		mvc.perform(get("/api/admin/content?access=pro_only&query=" + run).with(signedInAs(owner)))
			.andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].slug").value(post))
			.andExpect(jsonPath("$.items[0].effectiveAccess").value("pro_only"));
		change(owner, "{\"items\":[{\"type\":\"question\",\"slug\":\"" + free + "\"}],\"lang\":\"*\",\"access\":\"gold\"}")
			.andExpect(status().isBadRequest());

		change(owner, "{\"items\":[{\"type\":\"question\",\"slug\":\"" + free + "\"}],\"lang\":\"en\",\"access\":\"pro\"}")
			.andExpect(status().isOk());
		mvc.perform(post("/api/admin/content/status/reset").with(signedInAs(owner)).with(xsrf()).contentType(MediaType.APPLICATION_JSON)
			.content("{\"items\":[{\"type\":\"question\",\"slug\":\"" + free + "\"}]}")).andExpect(status().isOk());
		assertThat(JsonPath.<List<Object>>read(snapshot(), "$.items[?(@.slug == '" + free + "')]")).isEmpty();
	}

	private String snapshot() throws Exception {
		return mvc.perform(get("/api/internal/content/status").header("X-Content-Token", TOKEN))
			.andReturn().getResponse().getContentAsString();
	}

	private String version() throws Exception {
		return JsonPath.read(snapshot(), "$.version");
	}

}
