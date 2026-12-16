package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ExpiryOffer;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.persistence.ExpiryOfferRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The trial-expiry offer ({@link ExpiryOffer}): Pro 3 months at 79k for 48 hours after a never-paying member's free Pro
 * ended, once per member. Read by /api/pro/status, the Today card and checkout; priced by
 * {@link PaymentService#createOrder} (the server price, not the page's). The window counts as used, and is then the
 * only one the member ever gets, when an order is created with it or the offer mail goes out.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ExpiryOfferService {

	private final ExpiryOfferRepository offers;

	private final Clock clock;

	/** The reminder or the offer running now for this member; empty otherwise. */
	@Transactional(readOnly = true)
	public Optional<ExpiryOffer> current(long userId) {
		return ExpiryOffer.evaluate(offers.facts(userId), clock.instant());
	}

	/**
	 * The end of this member's free Pro while it still runs and they never paid (granted, invite, gift code, referral,
	 * contribution); empty when they paid once, have no free Pro, or have it without an end. The Today card offers
	 * them the site's running deal to keep Pro, stacked after the free time (16/12/2026).
	 */
	@Transactional(readOnly = true)
	public Optional<Instant> giftedUntil(long userId) {
		ExpiryOffer.Facts facts = offers.facts(userId);
		Instant end = facts.freeEnd();
		return !facts.everPaid() && end != null && clock.instant().isBefore(end) ? Optional.of(end) : Optional.empty();
	}

	/**
	 * The offer price of {@code plan} for this member at {@code now}, null when the offer does not apply. Called by
	 * checkout inside the order transaction (the member's lock is held).
	 */
	Integer priceFor(long userId, Plan plan, Instant now) {
		if (!ExpiryOffer.PLAN.equals(plan.code()) || ExpiryOffer.PRICE_VND >= plan.priceVnd()) {
			return null;
		}
		return ExpiryOffer.evaluate(offers.facts(userId), now).filter(ExpiryOffer::isOffer)
			.map(o -> ExpiryOffer.PRICE_VND)
			.orElse(null);
	}

	/** An order was created at the offer price: the window is used (it stays the member's only one). */
	void used(long userId, long orderId, Instant now) {
		ExpiryOffer.evaluate(offers.facts(userId), now).filter(ExpiryOffer::isOffer).ifPresent(o -> {
			offers.use(userId, o.proEndsAt());
			offers.linkOrder(userId, orderId);
		});
	}

	/** Members who may get the offer mail now (free Pro ended within the window, never paid, not mailed yet). */
	@Transactional(readOnly = true)
	public List<Long> mailCandidates(Instant now, int limit) {
		return offers.recentlyExpired(now.minus(ExpiryOffer.WINDOW), now, limit);
	}

	/**
	 * Claims the one offer mail of this member: the window is stored as used and marked mailed. Empty when the offer
	 * does not run for them now or the mail already went out.
	 */
	@Transactional
	public Optional<ExpiryOffer> claimMail(long userId, Instant now) {
		Optional<ExpiryOffer> offer = ExpiryOffer.evaluate(offers.facts(userId), now).filter(ExpiryOffer::isOffer);
		if (offer.isEmpty()) {
			return Optional.empty();
		}
		offers.use(userId, offer.get().proEndsAt());
		return offers.markMailed(userId, offer.get().proEndsAt(), now) ? offer : Optional.empty();
	}

	/** The mail could not be queued (monthly marketing cap): it may go out on a later run. */
	@Transactional
	public void releaseMail(long userId) {
		offers.unmarkMailed(userId);
	}

	/** Offer mails sent since {@code since}. */
	@Transactional(readOnly = true)
	public long mailedSince(Instant since) {
		return offers.mailedSince(since);
	}

}
