package com.vinhnq.api.shared.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** OpenAPI document served at /api/docs/openapi.json (UI at /api/docs); ADMIN/OWNER only unless API_DOCS_PUBLIC. */
@Configuration(proxyBeanMethods = false)
class OpenApiConfig {

	@Bean
	OpenAPI openApi(AppProperties app) {
		return new OpenAPI()
			.info(new Info().title("Sổ ôn Backend API")
				.version("v1")
				.description("""
						Same-origin BFF API. Sign in with Google (`GET /api/auth/login`) or email + password; the \
						browser only holds the HttpOnly `SESSION` cookie. Unsafe methods need `X-XSRF-TOKEN` = \
						cookie `XSRF-TOKEN`. Errors are RFC 9457 ProblemDetail with an extra `error` code."""))
			.servers(List.of(new Server().url(app.baseUrl())))
			.components(new Components()
				.addSecuritySchemes("session",
						new SecurityScheme().type(SecurityScheme.Type.APIKEY).in(SecurityScheme.In.COOKIE).name("SESSION"))
				.addSecuritySchemes("xsrf", new SecurityScheme().type(SecurityScheme.Type.APIKEY)
					.in(SecurityScheme.In.HEADER)
					.name("X-XSRF-TOKEN")))
			.addSecurityItem(new SecurityRequirement().addList("session").addList("xsrf"));
	}

}
