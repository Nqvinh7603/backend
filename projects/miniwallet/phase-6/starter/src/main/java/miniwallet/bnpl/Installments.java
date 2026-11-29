package miniwallet.bnpl;

import java.time.LocalDate;
import java.util.List;

/** Tính lịch trả góp. Hàm thuần, không đụng DB. */
public final class Installments {

	private Installments() {
	}

	/**
	 * TODO(lab wrapper-bigdecimal-va-string): chia total đồng thành n kỳ; tổng các kỳ phải đúng bằng total
	 * (1.000.000 / 3 = 333.333, 333.333, 333.334). Không dùng double.
	 */
	public static long[] split(long total, int n) {
		throw new UnsupportedOperationException("TODO: split");
	}

	/**
	 * TODO(lab datetime-timezone-cho-backend): ngày đến hạn của n kỳ, mỗi kỳ cách nhau một tháng tính từ ngày mua;
	 * mua 31/01 thì 28/02, 31/03, 30/04.
	 */
	public static List<LocalDate> dueDates(LocalDate purchaseDate, int n) {
		throw new UnsupportedOperationException("TODO: dueDates");
	}
}
