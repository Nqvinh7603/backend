package com.vinhnq.api.referral.application;

import com.vinhnq.api.user.domain.AccountVerified;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Pays a pending referral once its account is verified. Synchronous right after the verification commits (own
 * transaction, see {@link ReferralService#reward}), so the member who just opened the link already sees Pro. The
 * publication is kept in {@code event_publication} until the reward committed; a replay finds nothing pending.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class ReferralEventHandlers {

	private final ReferralService referrals;

	@TransactionalEventListener
	public void on(AccountVerified event) {
		referrals.reward(event.userId());
	}

}
