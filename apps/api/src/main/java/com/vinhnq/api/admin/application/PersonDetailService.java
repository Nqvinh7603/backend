package com.vinhnq.api.admin.application;

import com.vinhnq.api.admin.domain.PersonDetail;
import com.vinhnq.api.admin.domain.PersonDetail.Account;
import com.vinhnq.api.admin.persistence.PersonDetailRepository;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.VnDay;
import java.time.Clock;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only activity summary of one account for the owner (support, abuse prevention). Not impersonation: nothing
 * here signs in as or acts for the user. Every successful view writes audit_log {@code people.detail.view}.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class PersonDetailService {

	public static final String AUDIT_ACTION = "people.detail.view";

	private final PersonDetailRepository detail;

	private final AuditService audit;

	private final Clock clock = Clock.systemUTC();

	/** One transaction: the summary is a single snapshot and the audit row commits with it. */
	@Transactional
	public PersonDetail view(long actorId, long userId, String lang) {
		Account account = detail.account(userId).orElseThrow(() -> new NotFoundException("User not found"));
		int[] progress = detail.progressCounts(userId, VnDay.dueBefore(clock.instant()));
		PersonDetail result = new PersonDetail(account, detail.onboarding(userId),
				new PersonDetail.Interview(progress[0], progress[1], detail.recentViews(userId, lang)),
				detail.code(userId), detail.trial(userId),
				new PersonDetail.Saved(progress[2], detail.recentSaved(userId, lang)), detail.boards(userId),
				detail.funnel(userId),
				new PersonDetail.Payments(detail.orders(userId), detail.requests(userId), detail.referral(userId),
						detail.entitlements(userId)),
				detail.activity(userId));
		audit.record(actorId, AUDIT_ACTION, "user:" + userId, Map.of());
		return result;
	}

}
