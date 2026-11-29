package miniwallet.bnpl;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Tính lịch trả góp. Hàm thuần, không đụng DB. */
public final class Installments {

	private Installments() {
	}

	/** Chia total đồng thành n kỳ: các kỳ bằng nhau, kỳ cuối nhận phần dư. Bất biến: tổng các kỳ == total. */
	public static long[] split(long total, int n) {
		if (n < 1 || total < n) {
			throw new IllegalArgumentException("cannot split " + total + " into " + n);
		}
		long[] parts = new long[n];
		long base = total / n;
		Arrays.fill(parts, base);
		parts[n - 1] += total - base * n;
		return parts;
	}

	/**
	 * Ngày đến hạn kỳ k = ngày mua (theo giờ Việt Nam) + k tháng, cộng từ ngày mua gốc chứ không cộng dồn:
	 * mua 31/01 thì 28/02, 31/03, 30/04 (cộng dồn sẽ trôi thành 28/03, 28/04).
	 */
	public static List<LocalDate> dueDates(LocalDate purchaseDate, int n) {
		List<LocalDate> dates = new ArrayList<>(n);
		for (int k = 1; k <= n; k++) {
			dates.add(purchaseDate.plusMonths(k));
		}
		return dates;
	}
}
