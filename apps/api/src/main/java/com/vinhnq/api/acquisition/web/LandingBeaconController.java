package com.vinhnq.api.acquisition.web;

import com.vinhnq.api.acquisition.application.LandingBeaconService;
import com.vinhnq.api.shared.security.ClientIp;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Public landing beacon: always 204, like the post-read counter. */
@RestController
@Tag(name = "Acquisition", description = "Landing counts from the browser beacon")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class LandingBeaconController {

	static final String PATH = "/api/landings";

	private final LandingBeaconService landing;

	record Beacon(String source) {
	}

	@PostMapping(PATH)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void beacon(@RequestBody Beacon body, HttpServletRequest request) {
		landing.beacon(ClientIp.of(request), body.source(), request.getHeader(HttpHeaders.USER_AGENT));
	}

}