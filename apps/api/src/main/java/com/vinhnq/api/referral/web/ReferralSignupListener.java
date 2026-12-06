package com.vinhnq.api.referral.web;

import com.vinhnq.api.referral.application.ReferralService;
import com.vinhnq.api.user.domain.AccountCreated;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * A new account: if the sign-up request (password form or Google callback) carries the {@code sr_rf} cookie, store the
 * referral. Runs synchronously right after the account committed, still on the request thread, which is why it lives
 * in the web layer: the cookie is read from the current request. An account Google already verified is noted as
 * verified at once; a password account waits for {@code AccountVerified}. Either way nothing is paid before the friend
 * studied (the referral job). A replay without a request (restart) does nothing.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReferralSignupListener {

	private final ReferralService referrals;

	@TransactionalEventListener
	public void on(AccountCreated event) {
		HttpServletRequest request = RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs
				? attrs.getRequest() : null;
		String code = ReferralCookies.value(request, ReferralCookies.REFERRAL);
		if (code == null) {
			return;
		}
		boolean stored = referrals.capture(event.userId(), code, ReferralCookies.value(request, ReferralCookies.REFERRER));
		if (stored && event.verified()) {
			referrals.verified(event.userId(), Instant.now());
		}
	}

}
