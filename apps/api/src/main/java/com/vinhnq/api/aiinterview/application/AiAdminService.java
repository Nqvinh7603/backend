package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiSpend;
import com.vinhnq.api.aiinterview.persistence.AiUsageRepository;
import com.vinhnq.api.aiinterview.domain.OttoSample;
import com.vinhnq.api.aiinterview.persistence.OttoMessageRepository;
import java.util.List;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Admin panel of the AI interview: this month's spend against the cap (analytics.read) and the kill switch
 * (features.manage, audited). Pausing stops new grading at once; history stays readable.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class AiAdminService {

	private static final int TOP_USERS = 10;

	private final AiUsageRepository usage;

	private final GradingModel model;

	private final AiProperties props;

	private final OttoProperties otto;

	private final OttoMessageRepository messages;

	private final AuditService audit;

	private final Clock clock;

	private LocalDate today() {
		return LocalDate.now(clock.withZone(AiInterviewService.ZONE));
	}

	@Transactional(readOnly = true)
	public AiSpend spend(Actor actor) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		LocalDate today = today();
		LocalDate month = today.withDayOfMonth(1);
		AiUsageRepository.MonthTotals totals = usage.totals(month);
		AiUsageRepository.MonthTotals chat = usage.chatTotals(month);
		return new AiSpend(month, totals.cost(), props.monthlyBudgetUsd(), usage.dayCost(today),
				props.dailyBudgetUsd(), totals.calls(), totals.refusals(), usage.paused(), model.configured(),
				props.model(), usage.topUsers(month, TOP_USERS), new AiSpend.Chat(otto.model(), chat.calls(),
						chat.refusals(), chat.cost(), usage.chatDayCost(today), otto.dailyBudgetUsd()));
	}

	/** Recent "Hỏi Otto" exchanges for quality review, without any account detail (analytics.read). */
	@Transactional(readOnly = true)
	public List<OttoSample> ottoSamples(Actor actor, long before, int limit) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		return messages.samples(Math.max(0, before), Math.clamp(limit, 1, 100));
	}

	@Transactional
	public AiSpend pause(Actor actor, boolean paused) {
		RbacPolicy.require(actor, Permission.FEATURES_MANAGE);
		boolean before = usage.paused();
		if (before != paused) {
			usage.setPaused(paused, actor.userId(), clock.instant());
			audit.record(actor.userId(), paused ? "ai.pause" : "ai.resume", "feature:ai_interview",
					Map.of("before", String.valueOf(before), "after", String.valueOf(paused)));
		}
		return spend(actor);
	}

}
