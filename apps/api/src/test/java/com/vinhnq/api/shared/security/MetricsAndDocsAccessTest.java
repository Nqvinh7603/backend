package com.vinhnq.api.shared.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.rbac.domain.SystemRole;
import org.junit.jupiter.api.Test;

class MetricsAndDocsAccessTest extends IntegrationTestSupport {

	@Test
	void givenDirectRequestFromInsideTheHost_whenScraping_thenPrometheusTextWithAppJvmAndPoolMetrics()
			throws Exception {
		mvc.perform(get("/api/me").with(signedInAs(existingUser()))).andExpect(status().isOk());

		String body = mvc.perform(get("/api/actuator/prometheus"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();

		assertThat(body).contains("jvm_memory_used_bytes")
			.contains("hikaricp_connections_max")
			.containsPattern("http_server_requests_seconds_count\\{[^}]*uri=\"/api/me\"")
			.contains("application=\"sob-api\"");
	}

	@Test
	void givenRequestThroughThePublicProxy_whenScrapingWithoutToken_then401() throws Exception {
		mvc.perform(get("/api/actuator/prometheus").header("CF-Connecting-IP", "198.51.100.1"))
			.andExpect(status().isUnauthorized());
		mvc.perform(get("/api/actuator/prometheus").header("X-Forwarded-For", "198.51.100.1")
			.header("Authorization", "Bearer wrong")).andExpect(status().isUnauthorized());
	}

	@Test
	void givenMetricsToken_whenScrapingThroughProxy_then200() throws Exception {
		mvc.perform(get("/api/actuator/prometheus").header("CF-Connecting-IP", "198.51.100.1")
			.header("Authorization", "Bearer test-metrics-token")).andExpect(status().isOk());
	}

	@Test
	void givenRoles_whenOpeningApiDocs_thenOnlyAdminAndOwnerSeeThem() throws Exception {
		mvc.perform(get("/api/docs/openapi.json")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/docs/openapi.json").with(signedInAs(existingUser()))).andExpect(status().isForbidden());

		mvc.perform(get("/api/docs/openapi.json").with(signedInAs(existingUser(SystemRole.ADMIN))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.openapi").exists())
			.andExpect(jsonPath("$.info.title").value("Sổ ôn Backend API"))
			.andExpect(jsonPath("$.paths['/api/progress'].put.summary").exists())
			.andExpect(jsonPath("$.tags[*].name").value(org.hamcrest.Matchers.hasItems("Progress", "Admin: roles",
					"Auth")))
			.andExpect(jsonPath("$.components.securitySchemes.session.in").value("cookie"));
		int ui = mvc.perform(get("/api/docs").with(signedInAs(existingUser(SystemRole.OWNER))))
			.andReturn()
			.getResponse()
			.getStatus();
		assertThat(ui).isIn(200, 302);
	}

}
