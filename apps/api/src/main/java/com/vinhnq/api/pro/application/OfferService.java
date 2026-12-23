package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.ExpiryOffer;
import com.vinhnq.api.pro.domain.LaunchOffer;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.Promo;
import com.vinhnq.api.pro.domain.Voucher;
import com.vinhnq.api.pro.persistence.OfferRepository;
import com.vinhnq.api.pro.persistence.PaymentRepository;
import com.vinhnq.api.pro.persistence.VoucherRepository;
import com.vinhnq.api.settings.application.BannerService;
import com.vinhnq.api.settings.domain.BannerAudience;
import com.vinhnq.api.settings.domain.SiteBanner;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The Pro offer card on Today and the "còn N ngày" line under a Pro lock. The offer is read from what the site already
 * advertises, never hard-coded: the voucher in the active banner's link ({@code ?voucher=CODE}), when it is valid now
 * for this member; otherwise the launch promo ({@code pro_promo}) while it applies. Nothing for Pro members, except
 * a never-paying member on free Pro with an end (16/12/2026): they get the same offer as stage GIFTED with the end of
 * their free Pro, since paid time stacks after it (key {@code gifted:<offer key>}, its own dismissal).
 */
@Service
public class OfferService {

	private final OfferRepository offers;

	private final VoucherRepository vouchers;

	private final PaymentRepository payments;

	private final BannerService banners;

	private final EntitlementService entitlements;

	private final ExpiryOfferService expiryOffers;

	private final ZoneId zone;

	private final Clock clock;

	OfferService(OfferRepository offers, VoucherRepository vouchers, PaymentRepository payments, BannerService banners,
			EntitlementService entitlements, ExpiryOfferService expiryOffers, ProProperties properties, Clock clock) {
		this.expiryOffers = expiryOffers;
		this.offers = offers;
		this.vouchers = vouchers;
		this.payments = payments;
		this.banners = banners;
		this.entitlements = entitlements;
		this.zone = properties.dayZone();
		this.clock = clock;
	}

	/**
	 * The offer running now for this member, with {@link LaunchOffer#card()} set; empty for Pro or no offer. The
	 * member's own trial-expiry reminder / offer comes first (the reminder while their free Pro still runs).
	 */
	@Transactional(readOnly = true)
	public Optional<LaunchOffer> current(long userId) {
		Instant now = clock.instant();
		Optional<LaunchOffer> personal = expiryOffers.current(userId).flatMap(o -> expiryOffer(o, now))
			.map(offer -> offer.withCard(!offers.isDismissed(userId, offer.key())));
		if (personal.isPresent()) {
			return personal;
		}
		if (entitlements.status(userId).isPro()) {
			return expiryOffers.giftedUntil(userId).flatMap(end -> running(userId, now).map(offer -> offer.gifted(end)))
				.map(offer -> offer.withCard(!offers.isDismissed(userId, offer.key())));
		}
		return running(userId, now).map(offer -> offer.withCard(
				offers.triedPro(userId) && !offers.isDismissed(userId, offer.key())));
	}

	/**
	 * The offer the site advertises now, as a member who never redeemed it sees it (for an offer email campaign);
	 * empty when nothing runs. Pro members are the campaign's audience filter, not checked here.
	 */
	@Transactional(readOnly = true)
	public Optional<LaunchOffer> advertised() {
		return running(0L, clock.instant());
	}

	/**
	 * The lowest price of {@code planCode} everyone can have now: a voucher applied by itself at checkout, the banner's
	 * voucher or the launch promo. Ignores the member's own trial-expiry price.
	 */
	@Transactional(readOnly = true)
	public Optional<LaunchOffer> publicOffer(String planCode, long userId, Instant now) {
		List<Plan> plans = payments.plans(now).stream().filter(p -> p.code().equals(planCode) && p.onSale(now) && !p.isCourse()).toList();
		Stream<LaunchOffer> auto = PaymentService.AUTO_VOUCHERS.stream()
			.flatMap(code -> vouchers.findByCode(code).stream())
			.flatMap(v -> voucherOffer(v, v.endsAt(), plans, userId, now).stream());
		Stream<LaunchOffer> banner = BannerService.showingTo(banners.activeBanners(), BannerAudience.FREE, now)
			.stream()
			.flatMap(b -> voucherCode(b.link()).flatMap(vouchers::findByCode)
				.flatMap(v -> voucherOffer(v, v.endsAt() != null ? v.endsAt() : b.endsAt(), plans, userId, now))
				.stream());
		return Stream.of(auto, banner, promoOffer(payments.promo(), plans, now).stream())
			.flatMap(o -> o)
			.filter(o -> o.planCode().equals(planCode))
			.min(Comparator.comparingInt(LaunchOffer::priceVnd));
	}

	/** What {@code planCode} costs this member now without typing a code: its public offer, else its list price; empty when not on sale. */
	@Transactional(readOnly = true)
	public Optional<Integer> priceNow(String planCode, long userId) {
		Instant now = clock.instant();
		return publicOffer(planCode, userId, now).map(LaunchOffer::priceVnd)
			.or(() -> payments.plan(planCode, now).filter(p -> p.onSale(now)).map(Plan::priceVnd));
	}

	/** The X on the Today card: hidden for this offer only; a new offer shows again. */
	@Transactional
	public void dismiss(long userId, String key) {
		offers.dismiss(userId, key);
	}

	private Optional<LaunchOffer> running(long userId, Instant now) {
		List<Plan> plans = payments.plans(now).stream().filter(p -> p.onSale(now) && !p.isNotebook() && !p.isCourse()).toList();
		// Offers are for members without Pro: the banner free members see.
		Optional<LaunchOffer> fromBanner = BannerService.showingTo(banners.activeBanners(), BannerAudience.FREE, now)
			.flatMap(b -> voucherCode(b.link()).flatMap(vouchers::findByCode).flatMap(v -> voucherOffer(v,
					v.endsAt() != null ? v.endsAt() : b.endsAt(), plans, userId, now)));
		return fromBanner.or(() -> promoOffer(payments.promo(), plans, now));
	}

	private Optional<LaunchOffer> expiryOffer(ExpiryOffer offer, Instant now) {
		return payments.plans(now)
			.stream()
			.filter(p -> p.code().equals(ExpiryOffer.PLAN) && p.onSale(now) && ExpiryOffer.PRICE_VND < p.priceVnd())
			.findFirst()
			.map(p -> new LaunchOffer(offer.key(), null, p.code(), p.months(), p.days(), p.lifetime(),
					ExpiryOffer.PRICE_VND, p.priceVnd(), offer.offerEndsAt(),
					LaunchOffer.daysLeft(offer.offerEndsAt(), now, zone), false, offer.stage().name(),
					offer.proEndsAt()));
	}

	private Optional<LaunchOffer> voucherOffer(Voucher voucher, Instant endsAt, List<Plan> plans, long userId,
			Instant now) {
		if (voucher.problem(now, vouchers.userRedemptions(voucher.code(), userId)) != null) {
			return Optional.empty();
		}
		// The plan the voucher names first (the banner advertises it), else the plan where it saves the most.
		Optional<Plan> plan = voucher.planCodes() != null && !voucher.planCodes().isEmpty()
				? voucher.planCodes().stream().flatMap(c -> plans.stream().filter(p -> p.code().equals(c))).findFirst()
				: plans.stream().filter(voucher::coversPlan).max(Comparator.comparingInt(p -> p.priceVnd() - voucher.priceFor(p.priceVnd())));
		return plan.map(p -> new LaunchOffer("voucher:" + voucher.code(), voucher.code(), p.code(), p.months(), p.days(),
				p.lifetime(), voucher.priceFor(p.priceVnd()), p.priceVnd(), endsAt,
				LaunchOffer.daysLeft(endsAt, now, zone), false));
	}

	private Optional<LaunchOffer> promoOffer(Promo promo, List<Plan> plans, Instant now) {
		LocalDate today = LocalDate.ofInstant(now, zone);
		Instant endsAt = promo.endsAt(zone);
		return plans.stream()
			.filter(p -> promo.appliesTo(p.code(), today) && promo.priceVnd() < p.priceVnd())
			.findFirst()
			.map(p -> new LaunchOffer("promo:" + p.code() + ":" + (promo.endsOn() == null ? "open" : promo.endsOn()),
					null, p.code(), p.months(), p.days(), p.lifetime(), promo.priceVnd(), p.priceVnd(), endsAt,
					LaunchOffer.daysLeft(endsAt, now, zone), false));
	}

	/** {@code CODE} of a site link {@code /me/pro/?voucher=CODE}, normalized; empty when absent or malformed. */
	static Optional<String> voucherCode(String link) {
		if (link == null || link.isBlank()) {
			return Optional.empty();
		}
		String query;
		try {
			query = URI.create(link.strip()).getRawQuery();
		}
		catch (IllegalArgumentException e) {
			return Optional.empty();
		}
		if (query == null) {
			return Optional.empty();
		}
		for (String pair : query.split("&")) {
			int eq = pair.indexOf('=');
			if (eq > 0 && pair.substring(0, eq).equals("voucher")) {
				String code = Voucher.normalize(URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8));
				return code != null && Voucher.CODE.matcher(code).matches() ? Optional.of(code) : Optional.empty();
			}
		}
		return Optional.empty();
	}

}
