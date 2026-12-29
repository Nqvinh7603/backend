package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.aiinterview.domain.AiTier;
import com.vinhnq.api.coderun.application.CodeRunProperties;
import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.application.ProProperties;
import com.vinhnq.api.pro.domain.Plan;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.stereotype.Component;

/**
 * What Otto knows about SteelReed itself (plans, prices, quotas, features), put in the system prompt after the fixed
 * rules. Prices come from the public price list ({@link PaymentService#publicOffers()}, cached), quotas from
 * {@link AiProperties} / {@link OttoProperties}, and only features launched to members appear
 * ({@link FeatureFlags}). Nothing here is typed by hand that the API already knows: Otto never invents a price.
 * Links are site paths in the reader's language (Vietnamese: no prefix, English: {@code /en}).
 */
@Component
public class OttoSiteFacts {

	private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");

	private static final String LIFETIME_PLAN = "PRO_LIFE";

	private static final String WALLET_COURSE_PLAN = "COURSE_EWALLET";

	/** Audiences that mean "members can use it" (a Pro- or Max-only launch counts: members can buy it). */
	private static final Set<Audience> LAUNCHED = Set.of(Audience.MEMBER, Audience.PRO, Audience.MAX,
			Audience.EVERYONE);

	private final PaymentService payments;

	private final FeatureFlags flags;

	private final AiProperties ai;

	private final OttoProperties otto;

	private final ProProperties pro;

	private final CodeRunProperties codeRuns;

	private final ContentStatusService content;

	private final Clock clock;

	OttoSiteFacts(PaymentService payments, FeatureFlags flags, AiProperties ai, OttoProperties otto,
			ProProperties pro, CodeRunProperties codeRuns, ContentStatusService content, Clock clock) {
		this.payments = payments;
		this.flags = flags;
		this.ai = ai;
		this.otto = otto;
		this.pro = pro;
		this.codeRuns = codeRuns;
		this.content = content;
		this.clock = clock;
	}

	/** The facts in {@code lang} ("en" or anything else = Vietnamese). */
	public String text(String lang) {
		boolean en = "en".equals(lang);
		String p = en ? "/en" : "";
		LocalDate today = LocalDate.now(clock.withZone(VN));
		StringBuilder b = new StringBuilder();
		b.append(en ? "SteelReed site facts (current, from the live configuration):\n"
				: "Thông tin về SteelReed (lấy từ cấu hình đang chạy):\n");

		b.append(en ? "\nPlans and prices (one-off payment by bank transfer, no auto-renewal; see " + p + "/pro/ and the "
				+ "policy page " + p + "/pro/policy/):\n"
				: "\nGói và giá (trả một lần qua chuyển khoản, không tự gia hạn; xem /pro/ và trang chính sách "
						+ "/pro/chinh-sach/):\n");
		List<PaymentService.PlanOffer> offers = payments.publicOffers();
		for (PaymentService.PlanOffer offer : offers) {
			Plan plan = offer.plan();
			b.append("- ").append(plan.name(lang)).append(" (").append(plan.isMax() ? "Pro Max" : "Pro").append("): ")
				.append(vnd(plan.priceVnd(), en)).append(", ").append(length(plan, en));
			offer.activePromo(today)
				.ifPresent(promo -> b.append(en ? "; launch price " : "; giá ưu đãi ")
					.append(vnd(promo.priceVnd(), en))
					.append(en ? " for the next " : " cho ")
					.append(promo.remaining())
					.append(en ? " orders" : " đơn tới")
					.append(promo.endsOn() == null ? "" : (en ? ", until " : ", đến hết ") + day(promo.endsOn())));
			if (plan.nextPriceVnd() != null && plan.nextPriceFrom() != null) {
				b.append(en ? "; becomes " : "; từ ").append(en ? vnd(plan.nextPriceVnd(), true) + " from "
						+ day(LocalDate.ofInstant(plan.nextPriceFrom(), VN))
						: day(LocalDate.ofInstant(plan.nextPriceFrom(), VN)) + " giá " + vnd(plan.nextPriceVnd(), false));
			}
			if (plan.availableUntil() != null) {
				b.append(en ? "; not sold any more from " : "; ngừng bán từ ")
					.append(day(LocalDate.ofInstant(plan.availableUntil(), VN)))
					.append(en ? ", members who have it keep it" : ", ai đã mua vẫn dùng tiếp");
			}
			b.append('\n');
		}
		// Hết ngày bán thì gói không còn trong danh sách trên, nhưng vẫn có người hỏi: nói rõ là đã ngừng bán.
		payments.plan(LIFETIME_PLAN)
			.filter(plan -> plan.availableUntil() != null && !clock.instant().isBefore(plan.availableUntil()))
			.ifPresent(plan -> b.append("- ").append(plan.name(lang))
				.append(en ? ": not sold any more since " : ": đã ngừng bán từ ")
				.append(day(LocalDate.ofInstant(plan.availableUntil(), VN)))
				.append(en ? "; members who have it keep it\n" : "; ai đã mua vẫn dùng tiếp\n"));
		if (offers.isEmpty()) {
			b.append(en ? "- (no plan on sale right now)\n" : "- (hiện chưa mở bán gói nào)\n");
		}
		if (launched(Flag.NOTEBOOK)) {
			for (Plan nb : payments.publicNotebookPlans()) {
				b.append("- ").append(en ? "Notebook \"" : "Sổ tay \"").append(nb.name(lang)).append("\": ")
					.append(vnd(nb.priceVnd(), en)).append(en ? ", yours for good (not part of Pro or Max)\n"
							: ", mua một lần dùng mãi (không nằm trong Pro hay Max)\n");
			}
			payments.publicCombo()
				.ifPresent(c -> b.append("- ").append(c.plan().name(lang)).append(": ").append(vnd(c.plan().priceVnd(), en))
					.append(c.savingVnd() > 0 ? (en ? ", saves " : ", rẻ hơn mua lẻ ") + vnd(c.savingVnd(), en) : "")
					.append('\n'));
		}

		if (launched(Flag.COURSE)) {
			// Người sắp mua hỏi "pro có chứa khoá ví điện tử không" (29/12/2026) mà Otto nói không có thông tin.
			payments.plan(WALLET_COURSE_PLAN)
				.ifPresent(c -> b.append("- ").append(en ? "Course \"" : "Khoá học \"").append(c.name(lang)).append("\" (")
					.append(p).append("/courses/ewallet/): ").append(vnd(c.priceVnd(), en))
					.append(en ? ", pay once and keep it, chapter 1 is free. Not part of any Pro plan (lifetime Pro "
							+ "included). Included in Pro Max for 3 and 12 months while the plan runs, not in Pro Max for 1 "
							+ "month.\n"
							: ", mua một lần giữ mãi, chương 1 miễn phí. Không nằm trong gói Pro nào, kể cả Pro trọn đời. Pro "
									+ "Max 3 tháng và 12 tháng đã gồm khoá này trong lúc gói còn hạn, Pro Max 1 tháng thì "
									+ "không.\n"));
			b.append(en ? "- Course on Git and GitHub with AI agents (" + p + "/courses/git/): free for members\n"
					: "- Khoá học Git và GitHub khi làm cùng AI agent (/courses/git/): miễn phí cho thành viên\n");
			b.append(en ? "- Course on reviewing Spring Boot code written by AI (" + p + "/courses/review/): free for members\n"
					: "- Khoá học Review code Spring Boot do AI viết (/courses/review/): miễn phí cho thành viên\n");
		}

		b.append(en ? "\nWhat each tier includes:\n" : "\nMỗi hạng có gì:\n");
		b.append(en ? "- Free (sign up with Google or email): full answers of the free questions, progress saved, spaced "
				+ "review, quizzes on free questions, roadmap, simulations, posts, SQL exercises.\n"
				: "- Miễn phí (đăng ký bằng Google hoặc email): đáp án đầy đủ câu miễn phí, lưu tiến độ, ôn lại theo lịch, "
						+ "trắc nghiệm câu miễn phí, lộ trình, mô phỏng, bài viết, bài tập SQL.\n");
		int maxOnly = content.maxQuestionCount(clock.instant());
		b.append(en ? "- Pro: all Pro questions with answers and sample code, quizzes and review on them, timed mock "
				+ "interview, run code with auto-grading. Up to " + pro.dailyLimit() + " Pro answers and "
				+ codeRuns.perDay() + " code runs a day.\n"
				: "- Pro: tất cả câu Pro kèm đáp án và code mẫu, trắc nghiệm và ôn lại các câu đó, phỏng vấn thử bấm giờ, "
						+ "chạy code chấm tự động. Mỗi ngày mở tối đa " + pro.dailyLimit() + " đáp án Pro và chạy code "
						+ codeRuns.perDay() + " lượt.\n");
		if (maxOnly > 0) {
			b.append(en ? "- Not in Pro: " + maxOnly + " senior questions are for Pro Max only. Members who paid for Pro "
					+ "before 22/12/2026 can still read them.\n"
					: "- Không nằm trong Pro: " + maxOnly + " câu senior chỉ có ở Pro Max. Ai trả phí mua Pro trước "
							+ "22/12/2026 vẫn đọc được.\n");
		}
		if (launched(Flag.PRO_MAX)) {
			b.append(en ? "- Pro Max: everything in Pro, the Max-only questions, every Review PR exercise, every incident "
					+ "lab, skill badges on the public profile, and more AI grading a day. What happens to a Pro plan "
					+ "that is still running when you buy Max: see " + p + "/pro/policy/.\n"
					: "- Pro Max: mọi thứ của Pro, thêm các câu chỉ có ở Max, mọi bài Review PR, mọi lab xử lý sự cố, huy "
							+ "hiệu kỹ năng trên hồ sơ và nhiều lượt AI chấm hơn mỗi ngày. Đang còn Pro mà mua Max thì tính "
							+ "thế nào: xem /pro/chinh-sach/.\n");
		}

		b.append(en ? "\nDaily AI quotas (Vietnam day, reset at midnight):\n" : "\nHạn mức AI mỗi ngày (theo giờ Việt Nam):\n");
		b.append(en ? "- Ask Otto (this chat): " : "- Hỏi Otto (khung chat này): ").append(perTier(otto::messagesPerDay, en))
			.append(en ? " messages; guests must sign in. Replies with no SteelReed source do not count.\n"
					: " tin; khách cần đăng nhập. Câu trả lời không có nguồn không bị tính.\n");
		if (launched(Flag.AI_INTERVIEW)) {
			b.append(en ? "- AI mock interview with grading (" + p + "/interview/ai/): " : "- Phỏng vấn thử chấm bằng AI (/interview/ai/): ")
				.append(perTier(ai::answersPerDay, en))
				.append(en ? " graded answers; " : " câu trả lời được chấm; ")
				.append(ai.questions(AiTier.FREE))
				.append(en ? " questions per session on Free, " : " câu mỗi buổi với Miễn phí, ")
				.append(ai.questions(AiTier.PRO))
				.append(en ? " on Pro and Max (follow-ups need Pro).\n" : " với Pro và Max (câu hỏi nối tiếp cần Pro).\n");
		}

		b.append(en ? "\nFeatures and where to find them:\n" : "\nTính năng và đường dẫn:\n");
		feature(b, en ? "Interview questions by topic, Junior to Senior" : "Câu hỏi phỏng vấn theo chủ đề, Junior đến Senior",
				p + "/interview/");
		feature(b, en ? "Skim the key cards fast" : "Lướt nhanh thẻ chốt", p + "/interview/skim/");
		feature(b, en ? "Spaced review of what you studied" : "Ôn lại theo lịch (lặp lại ngắt quãng)", p + "/interview/review/");
		feature(b, en ? "Quizzes" : "Trắc nghiệm", p + "/interview/quiz/");
		feature(b, en ? "Timed mock interview (Pro)" : "Phỏng vấn thử bấm giờ (Pro)", p + "/interview/mock/");
		feature(b, en ? "Interview prep plan: enter your interview date, get questions and notebook pages for each day, "
				+ "weakest areas first, 30-45 minutes a day" : "Lộ trình ôn cấp tốc: nhập ngày phỏng vấn, site xếp câu hỏi "
						+ "và trang sổ tay cho từng ngày, mảng yếu trước, 30-45 phút mỗi ngày", p + "/me/plan/");
		feature(b, en ? "Learning roadmap" : "Lộ trình học", p + "/roadmap/");
		feature(b, en ? "Daily challenge" : "Thử thách hằng ngày", en ? "/en/challenge/" : "/thu-thach/");
		feature(b, en ? "Invite friends: friends who sign up through your link and study earn Pro days, and so do you"
				: "Mời bạn bè: bạn bè đăng ký qua link của bạn và học đủ thì cả hai được thêm ngày Pro", p + "/me/invite/");
		if (launched(Flag.LEVEL_TEST)) {
			feature(b, en ? "Level test: 20 timed multiple-choice questions, then a coding round (Pro); tells Junior, "
					+ "Middle or Senior and your gaps" : "Kiểm tra trình độ: 20 câu trắc nghiệm bấm giờ rồi một bài code "
							+ "(Pro); biết bạn ở Junior, Middle hay Senior và còn hổng ở đâu", p + "/level-test/");
		}
		if (launched(Flag.NOTEBOOK)) {
			feature(b, en ? "Notebooks: the core theory of each topic, a 5-minute read, sold one by one"
					: "Sổ tay: lý thuyết cốt lõi từng chủ đề, đọc 5 phút, bán riêng từng cuốn", p + "/notebooks/");
		}
		if (launched(Flag.QUIZ_DUEL)) {
			feature(b, en ? "Quiz duel with a friend" : "Đấu nhanh trắc nghiệm với bạn bè", p + "/interview/duel/");
		}
		if (launched(Flag.REVIEW_PR)) {
			feature(b, en ? "Review PR: find the bugs in an AI-written pull request" : "Review PR: tìm lỗi trong PR do AI viết",
					p + "/review-pr/");
		}
		if (launched(Flag.INCIDENT_LABS)) {
			feature(b, en ? "Incident labs" : "Lab xử lý sự cố", p + "/incident-labs/");
		}
		feature(b, en ? "Your plan and orders" : "Gói của bạn và đơn hàng", p + "/me/pro/");
		return b.toString();
	}

	private boolean launched(Flag flag) {
		return LAUNCHED.contains(flags.audienceOf(flag));
	}

	private static void feature(StringBuilder b, String what, String path) {
		b.append("- ").append(what).append(": ").append(path).append('\n');
	}

	private static String perTier(java.util.function.ToIntFunction<AiTier> perDay, boolean en) {
		return (en ? "Free " : "Miễn phí ") + perDay.applyAsInt(AiTier.FREE) + ", Pro " + perDay.applyAsInt(AiTier.PRO)
				+ ", Max " + perDay.applyAsInt(AiTier.MAX);
	}

	private static String length(Plan plan, boolean en) {
		if (plan.lifetime()) {
			return en ? "lifetime (as long as SteelReed runs)" : "trọn đời (suốt thời gian SteelReed hoạt động)";
		}
		if (plan.dayBased()) {
			return plan.days() + (en ? " days" : " ngày");
		}
		return plan.months() + (en ? (plan.months() == 1 ? " month" : " months") : " tháng");
	}

	static String vnd(int amount, boolean en) {
		NumberFormat f = NumberFormat.getIntegerInstance(en ? Locale.US : Locale.forLanguageTag("vi-VN"));
		return en ? f.format(amount) + " VND" : f.format(amount) + "đ";
	}

	private static String day(LocalDate date) {
		return date.format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
	}

}
