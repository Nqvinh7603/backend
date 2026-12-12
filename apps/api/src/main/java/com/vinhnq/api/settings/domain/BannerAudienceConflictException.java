package com.vinhnq.api.settings.domain;

import com.vinhnq.api.shared.domain.ConflictException;

/**
 * 409 on saving an active banner: {@code conflict} is already on for {@code audience} in an overlapping window. The
 * detail names both, in Vietnamese then English (the admin page shows it as is).
 */
public class BannerAudienceConflictException extends ConflictException {

	public static final String CODE = "banner_audience_conflict";

	private final long conflictId;

	private final BannerAudience audience;

	public BannerAudienceConflictException(SiteBanner conflict, BannerAudience audience) {
		super("Banner #%d «%s» đang bật cho %s trong khoảng thời gian trùng. Tắt hoặc bỏ đối tượng đó trước. / Banner #%d \"%s\" is already on for %s in an overlapping period. Turn it off or drop that audience first."
			.formatted(conflict.id(), conflict.textVi(), audience.labelVi(), conflict.id(), conflict.textEn(),
					audience.labelEn()));
		this.conflictId = conflict.id();
		this.audience = audience;
	}

	public long conflictId() {
		return conflictId;
	}

	public BannerAudience audience() {
		return audience;
	}

}
