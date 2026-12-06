package com.vinhnq.api.readcount.web;

import com.vinhnq.api.readcount.application.ReadCountProperties;
import com.vinhnq.api.readcount.application.ReadCountService;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.web.HttpCaching;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Instant;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Post reads", description = "Anonymous per-post read counter: a beacon from the post page and the public totals")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReadCountController {

	static final String PATH = "/api/posts/reads";

	private final ReadCountService reads;

	private final ReadCountProperties properties;

	/** @param visitor random id the browser keeps in localStorage (optional) */
	record Beacon(String slug, String visitor) {
	}

	/** Public, no session or CSRF: always 204, whether the read was counted or dropped (bot, duplicate, cap). */
	@PostMapping(PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void read(@RequestBody Beacon body, HttpServletRequest request) {
		reads.record(body.slug(), body.visitor(), ClientIp.of(request), request.getHeader(HttpHeaders.USER_AGENT),
				Instant.now());
	}

	/** {@code {slug: total}} for posts with enough reads; the same for everyone, cached briefly by browsers and CDN. */
	@GetMapping(PATH)
	Map<String, Long> totals(HttpServletResponse response) {
		HttpCaching.publicFor(response, properties.cacheFor());
		return reads.totals();
	}

}
