package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.MailAutomation;
import com.vinhnq.api.mail.domain.MailKinds;
import com.vinhnq.api.mail.domain.MailLocale;
import com.vinhnq.api.mail.domain.MailMessage;
import com.vinhnq.api.mail.domain.NewPostMail;
import com.vinhnq.api.mail.domain.ReengageMail;
import com.vinhnq.api.mail.domain.StarterPlanMail;
import com.vinhnq.api.mail.domain.WelcomeMail;
import com.vinhnq.api.shared.config.AppProperties;
import java.time.Duration;
import java.util.List;
import org.springframework.stereotype.Component;

/**
 * The real template of each automated mail filled with sample data, for the admin Email screen's preview and "send me
 * a test". Links point at real pages; unsubscribe links carry a dummy token (they open the page, change nothing).
 */
@Component
public class MailSamples {

	static final String NAME = "Minh";

	private final MailComposer composer;

	private final String baseUrl;

	MailSamples(MailComposer composer, AppProperties app) {
		this.composer = composer;
		this.baseUrl = app.baseUrl();
	}

	public MailMessage sample(MailAutomation automation, MailLocale locale, String to) {
		String unsubscribe = url(locale, "/unsubscribe/?token=sample");
		return switch (automation) {
			case WELCOME -> composer.welcome(locale, to,
					new WelcomeMail(url(locale, "/interview/caching-redis/cache-aside-pattern/"),
							url(locale, "/architecture/kafka-consumer-group/"),
							url(locale, "/practice/sql/wallet-count-per-user/"), 3));
			case REVIEW_REMINDER -> composer.reviewReminder(locale, to, 12, 6, url(locale, "/interview/review/"),
					unsubscribe, null);
			case STARTER_PLAN -> composer.starterPlan(locale, to, new StarterPlanMail(1, "Middle",
					List.of(new StarterPlanMail.Question(
							locale == MailLocale.EN ? "How does HashMap work internally in Java 8+?"
									: "HashMap trong Java 8+ hoạt động bên trong như thế nào?",
							url(locale, "/interview/collections-dsa/hashmap-internals/")),
							new StarterPlanMail.Question(
									locale == MailLocale.EN ? "How does cache-aside work?" : "Cache-aside hoạt động thế nào?",
									url(locale, "/interview/caching-redis/cache-aside-pattern/")),
							new StarterPlanMail.Question(locale == MailLocale.EN ? "What is a database index?"
									: "Index trong database là gì?", url(locale, "/interview/sql/index-basics/")))),
					unsubscribe, null);
			case REENGAGE -> composer.reengage(locale, to,
					new ReengageMail(url(locale, "/interview/transactions/transactional-self-invocation-rollback-rules/"),
							"code", 3),
					unsubscribe, null);
			case CONTRIBUTION_ACCEPTED -> composer.notice(MailKinds.CONTRIBUTION_ACCEPTED, "contributionAccepted",
					locale, to, NAME, "/me/contributions/", List.of(), 7,
					locale == MailLocale.EN ? "Cache stampede: add the lock-based fix" : "Cache stampede: thêm cách khoá");
			case BUG_REPORT -> composer.notice(MailKinds.BUG_REPORT_ADMIN, "bugReport", locale, to, null,
					"/admin/content/feedback/",
					List.of(composer.text("bugReport.page", locale, "/interview/caching-redis/cache-aside-pattern/")),
					composer.text("bugReport.kind.bug", locale),
					locale == MailLocale.EN ? "The Run button does nothing on the SQL exercise." : "Bấm Chạy ở bài SQL không có phản hồi gì.",
					3);
			case CAMPAIGNS -> composer.newPost(locale, to,
					new NewPostMail(locale == MailLocale.EN ? "Kafka consumer groups, explained with a simulation"
							: "Kafka consumer group: hiểu bằng mô phỏng",
							locale == MailLocale.EN ? "How partitions are shared out, and what a rebalance really costs."
									: "Partition được chia cho consumer ra sao, và rebalance tốn gì.",
							url(locale, "/posts/"), null, null),
					unsubscribe, null);
			case WEEKLY_DIGEST -> composer.weeklyDigest(locale, to, 14, 5, 12, 6, url(locale, "/interview/review/"),
					unsubscribe, null);
			case PRO_EXPIRING -> composer.notice(MailKinds.PRO_EXPIRING, "proExpiring", locale, to, NAME, "/pro/",
					List.of(), "31/12/2026");
			case PRO_EXPIRY_OFFER -> composer.campaign(MailKinds.PRO_EXPIRY_OFFER, locale, to,
					new com.vinhnq.api.mail.domain.CampaignMail(composer.text("expiryOffer.subject", locale),
							composer.text("expiryOffer.heading", locale), composer.text("expiryOffer.body", locale),
							url(locale, "/me/pro/?plan=PRO_3M"), composer.text("expiryOffer.cta", locale),
							new com.vinhnq.api.mail.domain.CampaignMail.Offer(null,
									locale == MailLocale.EN ? "Pro 3 months" : "Pro 3 tháng", 79000, 109000,
									java.time.Instant.parse("2026-12-15T10:00:00Z"), 2)),
					unsubscribe, null);
			case ORDER_REMINDER -> composer.notice(MailKinds.PRO_ORDER_REMINDER, "orderReminder", locale, to, NAME,
					"/me/pro/",
					List.of(composer.text("orderReminder.plan", locale, locale == MailLocale.EN ? "Pro 1 month" : "Pro 1 tháng"),
							composer.text("orderReminder.amount", locale, "39.000 VND"),
							composer.text("orderReminder.memo", locale, "SR7K2QX"),
							composer.text("orderReminder.fast", locale, "Pro")),
					"SR7K2QX", "21:30 09/12");
			case PRO -> composer.notice(MailKinds.PRO_APPROVED, "proApproved", locale, to, NAME, "/interview/",
					List.of(), composer.text("proApproved.until", locale, "31/12/2026"));
			case ACCOUNT_DELETED -> composer.notice(MailKinds.ACCOUNT_DELETED, "accountDeleted", locale, to, NAME, "/",
					List.of());
			case CONDUCT -> composer.notice(MailKinds.CONDUCT_WARNING, "conductWarning", locale, to, NAME, "/terms/",
					List.of());
			case AUTH -> composer.verifyEmail(locale, to, NAME, url(locale, "/verify-email/?token=sample"),
					Duration.ofHours(24));
		};
	}

	/** {@link #sample} as a test mail: own kind (not counted as the automation's sends), subject marked as a test. */
	public MailMessage test(MailAutomation automation, MailLocale locale, String to) {
		MailMessage sample = sample(automation, locale, to);
		String prefix = locale == MailLocale.EN ? "[Test] " : "[Gửi thử] ";
		return new MailMessage(MailKinds.ADMIN_TEST, to, prefix + sample.subject(), sample.html(), sample.text());
	}

	private String url(MailLocale locale, String path) {
		return baseUrl + (locale == MailLocale.EN ? "/en" : "") + path;
	}

}
