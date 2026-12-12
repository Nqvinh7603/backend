package com.vinhnq.api.settings.domain;

import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Who sees a site banner. Every viewer is exactly one: GUEST (not signed in), FREE (signed in, no active Pro), PRO
 * (active Pro, not Max) or MAX (active Pro Max). Lifetime access counts by its plan; expired Pro is FREE.
 */
public enum BannerAudience {

	GUEST("khách chưa đăng nhập", "guests"), FREE("thành viên chưa có Pro", "free members"),
	PRO("thành viên Pro", "Pro members"), MAX("thành viên Pro Max", "Pro Max members");

	public static final List<BannerAudience> ALL = List.of(values());

	private final String labelVi;

	private final String labelEn;

	BannerAudience(String labelVi, String labelEn) {
		this.labelVi = labelVi;
		this.labelEn = labelEn;
	}

	public String labelVi() {
		return labelVi;
	}

	public String labelEn() {
		return labelEn;
	}

	/**
	 * The audience of one viewer from their effective tier.
	 * @param signedIn false for guests
	 * @param pro Pro is active now (lifetime included)
	 * @param max Pro Max is active now
	 */
	public static BannerAudience of(boolean signedIn, boolean pro, boolean max) {
		if (!signedIn) {
			return GUEST;
		}
		if (max) {
			return MAX;
		}
		return pro ? PRO : FREE;
	}

	/** Sorted, distinct; null or empty means everyone (requests from an older admin page). */
	public static List<BannerAudience> normalize(Collection<BannerAudience> audiences) {
		Set<BannerAudience> set = EnumSet.noneOf(BannerAudience.class);
		if (audiences != null) {
			audiences.stream().filter(Objects::nonNull).forEach(set::add);
		}
		return set.isEmpty() ? ALL : List.copyOf(set);
	}

}
