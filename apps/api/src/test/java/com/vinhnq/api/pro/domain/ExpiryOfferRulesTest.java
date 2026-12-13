package com.vinhnq.api.pro.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.pro.domain.ExpiryOffer.Facts;
import com.vinhnq.api.pro.domain.ExpiryOffer.Stage;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class ExpiryOfferRulesTest {

	private static final Instant END = Instant.parse("2026-12-20T03:00:00Z");

	@Test
	void givenFreeProEnding_whenWithinTwoDaysBefore_thenReminder_thenOfferFor48Hours_thenNothing() {
		Facts facts = new Facts(false, END, null);
		assertThat(ExpiryOffer.evaluate(facts, END.minus(Duration.ofDays(2)).minusSeconds(1))).isEmpty();
		assertThat(ExpiryOffer.evaluate(facts, END.minus(Duration.ofDays(2)))).get()
			.extracting(ExpiryOffer::stage).isEqualTo(Stage.REMINDER);
		ExpiryOffer offer = ExpiryOffer.evaluate(facts, END).orElseThrow();
		assertThat(offer.stage()).isEqualTo(Stage.OFFER);
		assertThat(offer.offerEndsAt()).isEqualTo(END.plus(Duration.ofHours(48)));
		assertThat(ExpiryOffer.evaluate(facts, END.plus(Duration.ofHours(48)).minusSeconds(1))).isPresent();
		assertThat(ExpiryOffer.evaluate(facts, END.plus(Duration.ofHours(48)))).isEmpty();
	}

	@Test
	void givenAPayerOrNoEndOrNoFreePro_thenNothing() {
		assertThat(ExpiryOffer.evaluate(new Facts(true, END, null), END)).isEmpty();
		assertThat(ExpiryOffer.evaluate(new Facts(false, null, null), END)).isEmpty();
	}

	@Test
	void givenAWindowAlreadyUsed_thenOnlyThatWindowCounts() {
		Instant used = END.minus(Duration.ofDays(30));
		assertThat(ExpiryOffer.evaluate(new Facts(false, END, used), END)).isEmpty();
		assertThat(ExpiryOffer.evaluate(new Facts(false, END, used), END.minus(Duration.ofDays(1)))).isEmpty();
		assertThat(ExpiryOffer.evaluate(new Facts(false, END, END), END.plusSeconds(60))).get()
			.extracting(ExpiryOffer::stage).isEqualTo(Stage.OFFER);
	}

	@Test
	void givenStages_thenDistinctCardKeys() {
		ExpiryOffer reminder = new ExpiryOffer(Stage.REMINDER, END, END.plus(ExpiryOffer.WINDOW));
		ExpiryOffer offer = new ExpiryOffer(Stage.OFFER, END, END.plus(ExpiryOffer.WINDOW));
		assertThat(reminder.key()).isNotEqualTo(offer.key()).matches("expiry:[a-z]+:\\d+");
	}

	@Test
	void givenTheOfferAndAVoucher_thenTheLowerWinsAndATieGoesToTheOffer() {
		assertThat(Price.of(109000, null, 54000, null, 79000).applied()).isEqualTo(Price.Applied.VOUCHER);
		assertThat(Price.of(109000, null, 79000, null, 79000).applied()).isEqualTo(Price.Applied.OFFER);
		assertThat(Price.of(109000, 49000, null, null, 79000).applied()).isEqualTo(Price.Applied.PROMO);
	}

}
