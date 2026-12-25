package com.vinhnq.api.aiinterview.application;

import com.vinhnq.api.aiinterview.domain.AiAdminView;
import com.vinhnq.api.aiinterview.domain.AiSpend;
import com.vinhnq.api.aiinterview.persistence.AiAdminRepository;
import com.vinhnq.api.aiinterview.persistence.AiUsageRepository;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.aiinterview.domain.OttoSample;
import com.vinhnq.api.aiinterview.domain.Profanity;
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

	private final OttoConduct conduct;

	private final AuditService audit;

	private final AiAdminRepository adminReads;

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

	/** Recent "Hỏi Otto" exchanges (analytics.read); who asked also needs users.read, and only the site owner sees it
	 * on questions from before the chat said admins see the name (privacy policy). */
	@Transactional(readOnly = true)
	public List<OttoSample> ottoSamples(Actor actor, long before, int limit) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		return messages.samples(Math.max(0, before), Math.clamp(limit, 1, 100),
				actor.has(Permission.USERS_READ), actor.isOwner());
	}

	/**
	 * Mails the rule against swearing to whoever wrote this message (users.manage, audited), once per message. Other
	 * admins are not told who it is on questions from before the chat said they would be.
	 */
	@Transactional
	public void remindOttoAuthor(Actor actor, long messageId) {
		RbacPolicy.require(actor, Permission.USERS_MANAGE);
		String question = messages.question(messageId).orElseThrow(() -> new NotFoundException("No such message"));
		if (!Profanity.in(question)) {
			throw new InvalidInputException("This message does not swear");
		}
		messages.markReminded(messageId, clock.instant()).ifPresent(userId -> {
			conduct.remind(userId);
			audit.record(actor.userId(), "otto.remind", "otto_message:" + messageId, Map.of());
		});
	}

	/** AI interview sessions newest first with their member, filtered, with the filtered total (analytics.read). */
	@Transactional(readOnly = true)
	public AiAdminView.SessionPage sessions(Actor actor, AiAdminView.Filter filter, int offset, int limit) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		return new AiAdminView.SessionPage(adminReads.sessions(filter, offset, limit), adminReads.countSessions(filter));
	}

	/**
	 * One session in full: the member's answers, grading and per-call tokens and cost (analytics.read, audited as
	 * {@code ai.session.view}). A session the member deleted comes back without any content, only what it cost.
	 */
	@Transactional
	public AiAdminView.SessionDetail session(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		AiAdminView.SessionRow row = adminReads.session(id).orElseThrow(() -> new NotFoundException("No such session"));
		List<AiAdminView.PositionedCall> calls = adminReads.calls(id);
		List<AiAdminView.Item> items = row.status() == AiAdminView.Status.DELETED ? List.of()
				: adminReads.items(id)
					.stream()
					.map(i -> new AiAdminView.Item(i.position(), i.slug(), i.topic(), i.title(), i.answer(), i.grade(),
							i.followAnswer(), i.followGrade(), i.answeredAt(),
							calls.stream()
								.filter(c -> c.position() != null && c.position() == i.position())
								.map(AiAdminView.PositionedCall::call)
								.toList()))
					.toList();
		audit.record(actor.userId(), "ai.session.view", "ai_session:" + id, Map.of("member", String.valueOf(row.userId())));
		return new AiAdminView.SessionDetail(row, items, calls);
	}

	/**
	 * Per-member usage (analytics.read): AI interview answers and "Hỏi Otto" questions today / 7 / 30 days and the cost
	 * in the range. Otto shows as counts and cost only, never its message text.
	 */
	@Transactional(readOnly = true)
	public AiAdminView.MemberPage members(Actor actor, AiAdminView.Filter filter, AiAdminView.MemberSort sort,
			int offset, int limit) {
		RbacPolicy.require(actor, Permission.ANALYTICS_READ);
		LocalDate today = today();
		return new AiAdminView.MemberPage(adminReads.members(filter, today, sort, offset, limit),
				adminReads.countMembers(filter, today), filter.from() == null ? today.minusDays(29) : filter.from(),
				filter.to() == null ? today : filter.to());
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
