package com.vinhnq.api.pro.web;

import com.vinhnq.api.pro.application.OfferService;
import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The Pro offer running now for the signed-in member (Today card, the days-left line under a Pro lock). */
@RestController
@Tag(name = "Pro", description = "Pro status, requests and payments of the signed-in user")
@RequestMapping("/api/pro/offer")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class OfferController {

	private final CurrentUser currentUser;

	private final OfferService offers;

	/** 204 when the member has Pro or nothing runs. */
	@GetMapping
	ResponseEntity<LaunchOffer> current(@AuthenticationPrincipal SessionUser principal) {
		return offers.current(currentUser.of(principal).id())
			.map(offer -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(offer))
			.orElseGet(() -> ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build());
	}

	record DismissBody(@NotNull @Pattern(regexp = "(voucher|promo|expiry|gifted):[A-Za-z0-9_:-]{1,40}") String key) {
	}

	/** The X on the Today card: that offer stays hidden for this member, on every device. */
	@PostMapping("/dismiss")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void dismiss(@AuthenticationPrincipal SessionUser principal, @Valid @RequestBody DismissBody body) {
		offers.dismiss(currentUser.of(principal).id(), body.key());
	}

}
