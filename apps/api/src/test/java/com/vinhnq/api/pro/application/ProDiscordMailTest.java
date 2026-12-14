package com.vinhnq.api.pro.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.FakeMailConfiguration.SentMail;
import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.pro.domain.OrderStatus;
import com.vinhnq.api.pro.domain.PaymentOrder;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Discord community (08/12/2026): the Pro area is opened by hand, so the payment-confirmed mail says how to ask for
 * it, and the expiring mail says the Pro area closes while the general community stays. Both languages.
 */
class ProDiscordMailTest extends IntegrationTestSupport {

	private static final String JOIN_VI = "Có chỗ nào chưa rõ khi ôn thì hỏi trong cộng đồng Discord chung (discord.gg/SxdnzMqgVD).";

	private static final String JOIN_EN = "Stuck on something while you study? Ask in the Discord community (discord.gg/SxdnzMqgVD).";

	@Autowired
	ProMails mails;

	@Autowired
	PlatformTransactionManager transactions;

	private void inTransaction(Runnable action) {
		new TransactionTemplate(transactions).executeWithoutResult(status -> action.run());
	}

	private static AppUser english(AppUser user) {
		return new AppUser(user.id(), user.googleSub(), user.email(), user.name(), user.avatarUrl(), user.role(),
				user.status(), user.createdAt(), user.lastLoginAt(), user.hasPassword(), user.notifyNewPosts(), "en",
				user.marketingConsentAt(), user.marketingConsentSource(), user.marketingOptOutAt(),
				user.marketingPromptDismissedAt());
	}

	private static PaymentOrder order(AppUser user) {
		Instant now = Instant.now();
		return new PaymentOrder(1, "SRDISCORD1", user.id(), "PRO_3M", 39000, 39000, 3, false, OrderStatus.CONFIRMED, now,
				now.plus(Duration.ofDays(1)), null, now, null, null, null, null, null, 0, 0);
	}

	@Test
	void givenConfirmedPayment_whenMailed_thenDiscordJoinLineInBothLanguages() {
		AppUser vi = existingUser();
		AppUser en = english(existingUser());
		Instant end = Instant.now().plus(Duration.ofDays(90));
		inTransaction(() -> {
			mails.paid(vi, order(vi), null, end);
			mails.paid(en, order(en), null, end);
		});

		SentMail viMail = lastMailTo(vi.email());
		assertThat(viMail.subject()).startsWith("Đã nhận thanh toán");
		assertThat(viMail.html()).contains(JOIN_VI);
		assertThat(viMail.text()).contains(JOIN_VI);
		SentMail enMail = lastMailTo(en.email());
		assertThat(enMail.html()).contains(JOIN_EN).doesNotContain("cộng đồng");
	}

	@Test
	void givenProEndingSoon_whenMailed_thenSaysTheProAreaClosesButTheCommunityStays() {
		AppUser vi = existingUser();
		AppUser en = english(existingUser());
		Instant end = Instant.now().plus(Duration.ofDays(7));
		inTransaction(() -> {
			mails.expiring(vi, end);
			mails.expiring(en, end);
		});

		assertThat(lastMailTo(vi.email()).html())
			.contains("Hết Pro bạn vẫn giữ tiến độ đã học và vẫn ở trong cộng đồng Discord chung.")
			.doesNotContain(JOIN_VI);
		assertThat(lastMailTo(en.email()).text())
			.contains("When Pro ends you keep your progress and stay in the Discord community.");
	}

}
