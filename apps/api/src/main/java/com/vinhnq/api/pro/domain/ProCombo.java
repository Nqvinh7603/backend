package com.vinhnq.api.pro.domain;

/**
 * Combo "Pro 3 tháng + trọn bộ 6 sổ tay" (owner decision 11/12/2026): one order, one payment, and its confirmation
 * grants both 3 months of Pro (exactly as {@link #PRO_PLAN}: extends the current Pro, Max freezes it the usual way) and
 * every notebook for good (as {@link Notebook#ALL_PLAN}). The pro_plan row ({@link #CODE}, V59) has
 * {@code notebook = 'all'} and {@code months = 3}.
 *
 * <p>Rules (kept simple on purpose):
 * <ul>
 * <li>One fixed price for everyone: notebooks already owned are not deducted (unlike {@link Notebook#comboPrice}).
 * A member who owns every notebook is not offered the combo (409 notebook_owned): 3 months of Pro alone is cheaper.
 * <li>Lifetime-Pro members are not offered it (409 already_lifetime), like any Pro plan.
 * <li>No voucher (RAMAT…), no promo and no launch bonus ever apply ({@link Voucher#coversPlan}).
 * <li>Sold only to members who may see notebooks ({@code NotebookAccess}), from {@code available_from} (13/12/2026).
 * </ul>
 */
public final class ProCombo {

	public static final String CODE = "COMBO_3M_NB_ALL";

	/** The Pro plan whose 3 months the combo grants; with {@link Notebook#ALL_PLAN} it is the "bought apart" price. */
	public static final String PRO_PLAN = "PRO_3M";

	private ProCombo() {
	}

	public static boolean is(String planCode) {
		return CODE.equals(planCode);
	}

	/** What the member saves against buying the two apart (0 when the combo is not cheaper). */
	public static int saving(int comboVnd, int separateVnd) {
		return Math.max(0, separateVnd - comboVnd);
	}

}
