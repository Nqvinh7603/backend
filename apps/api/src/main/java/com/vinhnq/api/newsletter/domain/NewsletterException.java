package com.vinhnq.api.newsletter.domain;

/**
 * A newsletter rule broken; {@code error} is the stable code in the ProblemDetail ({@code already_sent},
 * {@code no_subscribers}, {@code invalid_token}) and {@code status} its HTTP status.
 */
public class NewsletterException extends RuntimeException {

	private final String error;

	private final int status;

	private NewsletterException(int status, String error, String message) {
		super(message);
		this.status = status;
		this.error = error;
	}

	public static NewsletterException alreadySent(String slug) {
		return new NewsletterException(409, "already_sent", "Bài " + slug + " đã được gửi cho người đăng ký");
	}

	public static NewsletterException noSubscribers() {
		return new NewsletterException(409, "no_subscribers", "Chưa có ai đăng ký nhận email bài mới");
	}

	public static NewsletterException invalidToken() {
		return new NewsletterException(400, "invalid_token", "Liên kết hủy đăng ký không hợp lệ");
	}

	/** The campaign is not in a state that allows this (editing a sent one, scheduling a cancelled one…). */
	public static NewsletterException campaignState(String status) {
		return new NewsletterException(409, "campaign_state", "Chiến dịch đang ở trạng thái " + status);
	}

	/** An offer campaign while no voucher or promo runs. */
	public static NewsletterException noOffer() {
		return new NewsletterException(409, "no_offer", "Hiện không có ưu đãi nào đang chạy");
	}

	/** A schedule time that has already passed. */
	public static NewsletterException pastSchedule() {
		return new NewsletterException(400, "past_schedule", "Giờ hẹn phải ở tương lai");
	}

	public String error() {
		return error;
	}

	public int status() {
		return status;
	}

}
