package com.vinhnq.api.aiinterview.domain;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Whether a chat question is about SteelReed itself or how to study on it (plans, prices, quotas, features, where to
 * start), so Otto answers it from the site facts even when no interview question matches. A loose keyword check: a
 * false positive only costs one model call that ends in "no article on this topic".
 */
public final class SiteQuestion {

	/** Matched on the lower-cased text as typed (accents kept, so "gói" never matches "gọi"). */
	private static final Pattern ACCENTED = Pattern.compile("(?U)\\b(gói|giá|phí|mua|trả tiền|thanh toán|chuyển khoản"
			+ "|hạn mức|lượt|miễn phí|kiểm tra trình độ|trình độ|lộ trình|cấp tốc|kế hoạch|sổ tay|chấm|phỏng vấn thử"
			+ "|đấu nhanh|mời bạn|giới thiệu bạn|chính sách|hoàn tiền|tài khoản|thử thách|bắt đầu|ôn gì|ôn từ đâu"
			+ "|ôn tập|nâng cấp|gia hạn|trọn đời)\\b");

	/** Matched on the text without accents ("gia goi pro"), so only words with no unaccented twin in tech talk. */
	private static final Pattern PLAIN = Pattern.compile("\\b(pro|max|steelreed|otto|price|prices|pricing|cost|buy"
			+ "|plan|plans|quota|quotas|limit|limits|level test|roadmap|prep plan|notebook|notebooks|grading|mock"
			+ "|duel|invite|referral|policy|refund|account|payment|challenge|free|upgrade|lifetime|subscription"
			+ "|where to start|study plan|mien phi|kiem tra trinh do|lo trinh|so tay|chinh sach|hoan tien|han muc"
			+ "|bat dau|on gi|on tu dau|nang cap|tron doi|thanh toan)\\b");

	private static final Pattern MARKS = Pattern.compile("\\p{M}+");

	private SiteQuestion() {
	}

	public static boolean about(String text) {
		if (text == null || text.isBlank()) {
			return false;
		}
		String lower = text.toLowerCase(Locale.ROOT);
		String plain = MARKS.matcher(Normalizer.normalize(lower, Normalizer.Form.NFD)).replaceAll("").replace('đ', 'd');
		return ACCENTED.matcher(lower).find() || PLAIN.matcher(plain).find();
	}

}
