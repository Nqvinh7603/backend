package com.vinhnq.api.referral.application;

import com.vinhnq.api.user.domain.AccountVerified;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Notes that a referred account is verified and settles it (pays at once if the friend already studied enough, see
 * {@link ReferralService#settle}). Synchronous right after the verification commits, in its own transaction. The
 * publication is kept in {@code event_publication} until that committed; a replay changes nothing.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReferralEventHandlers {

	private final ReferralService referrals;

	@TransactionalEventListener
	public void on(AccountVerified event) {
		referrals.verified(event.userId(), Instant.now());
	}

}
