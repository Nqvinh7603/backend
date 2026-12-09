package com.vinhnq.api.pro.application;

import com.vinhnq.api.pro.domain.Feature;
import com.vinhnq.api.pro.domain.FeatureAccess;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.FeatureUseRepository;
import com.vinhnq.api.pro.persistence.FeatureUseRepository.Via;
import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.Clock;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** {@link Entitlements} over feature_use (first starts), the member's tier and the Max launch switch. */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class FeatureEntitlements implements Entitlements {

	private static final Pattern ITEM = Pattern.compile("[A-Za-z0-9][A-Za-z0-9._/-]{0,119}");

	private final EntitlementService entitlements;

	private final MaxLaunchService launch;

	private final FeatureUseRepository uses;

	private final EntitlementRepository locks;

	private final Clock clock;

	@Override
	@Transactional(readOnly = true)
	public FeatureAccess canUse(long userId, Feature feature, String item) {
		return decide(userId, feature, checked(item));
	}

	@Override
	@Transactional
	public FeatureAccess start(long userId, Feature feature, String item) {
		String id = checked(item);
		// Cùng khoá với cấp / gia hạn Pro: hai lần bắt đầu song song không thể cùng tiêu một lượt thử cuối.
		locks.lockUser(userId);
		FeatureAccess access = decide(userId, feature, id);
		if (!access.allowed()) {
			throw new ProException(403, "max_required", "Pro Max is required for this item");
		}
		Via via = switch (access.reason()) {
			case STAFF -> Via.STAFF;
			case MAX -> Via.MAX;
			default -> Via.TRIAL;
		};
		if (access.reason() == FeatureAccess.Reason.TRIAL) {
			uses.start(userId, feature, id, Via.TRIAL, clock.instant());
			// Mục đã mở bằng Max (nay hết Max) học tiếp bằng một lượt thử.
			uses.convertToTrial(userId, feature, id, clock.instant());
			return new FeatureAccess(true, false, FeatureAccess.Reason.STARTED, access.trialsUsed() + 1,
					access.trialsLimit());
		}
		if (access.reason() == FeatureAccess.Reason.STAFF || access.reason() == FeatureAccess.Reason.MAX) {
			uses.start(userId, feature, id, via, clock.instant());
		}
		return access;
	}

	private FeatureAccess decide(long userId, Feature feature, String item) {
		ProStatus status = entitlements.status(userId);
		FeatureAccess.Started started = uses.via(userId, feature, item)
			.map(v -> v == Via.TRIAL ? FeatureAccess.Started.TRIAL : FeatureAccess.Started.WITH_MAX)
			.orElse(FeatureAccess.Started.NO);
		return FeatureAccess.decide(feature, launch.launched(), status.bypass(), status.max(), status.isPro(), started,
				uses.trialsUsed(userId, feature));
	}

	private static String checked(String item) {
		if (item == null || !ITEM.matcher(item).matches()) {
			throw new InvalidInputException("item must be a slug of at most 120 characters");
		}
		return item;
	}

}
