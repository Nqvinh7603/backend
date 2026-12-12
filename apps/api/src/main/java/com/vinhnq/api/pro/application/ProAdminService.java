package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AccessTimeline;
import com.vinhnq.api.pro.domain.AdminMember;
import com.vinhnq.api.pro.domain.Entitlement;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.ProPolicy;
import com.vinhnq.api.pro.domain.ProRules;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.pro.domain.QuestionView;
import com.vinhnq.api.pro.domain.UserRef;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.ViewRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Direct grants, revocations, the Pro members list, view history and alerts (members.approve, rank rules). */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ProAdminService {

	private final EntitlementRepository entitlementRows;

	private final EntitlementService entitlements;

	private final ViewRepository views;

	private final UserService users;

	private final AuditService audit;

	private final ProMails mails;

	private final ProRequestService requests;

	private final org.springframework.context.ApplicationEventPublisher events;

	@Transactional(readOnly = true)
	public KeysetPage<AdminMember> members(Actor actor, String q, String cursor) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		return KeysetPage.of(entitlementRows.activePage(q, KeysetPage.idCursor(cursor), Instant.now(),
				KeysetPage.SIZE + 1), KeysetPage.SIZE, m -> m.entitlement().id());
	}

	/** Result of a direct grant: {@code mailed} = the user was told (notify on and their Pro actually changed). */
	public record Granted(AppUser user, boolean mailed) {
	}

	/**
	 * Gives Pro by email. {@code rawNote} is internal (admins only); {@code rawMessage} (≤ 300, plain text) goes into
	 * the user's mail. {@code notify} false sends nothing. No mail either when the grant changes nothing (the user
	 * already had Pro with no end, or ending later than this grant).
	 * @param expiresOn last local day of Pro (inclusive), null = no end
	 */
	@Transactional
	public Granted grant(Actor actor, String email, LocalDate expiresOn, String rawNote, String rawMessage,
			boolean notify) {
		if (email == null || email.isBlank()) {
			throw new InvalidInputException("email is required");
		}
		AppUser user = users.findByEmail(email.strip().toLowerCase(Locale.ROOT))
			.orElseThrow(() -> new NotFoundException("No user with this email"));
		ProPolicy.checkCanManage(actor, user.id(), user.role().rank());
		String note = ProRules.note(rawNote);
		String message = ProRules.grantMessage(rawMessage);
		Instant expiresAt = requests.endOfDay(expiresOn);
		entitlementRows.lockUser(user.id());
		ProStatus before = entitlements.ownStatus(user.id());
		long id = entitlements.grant(user.id(), EntitlementSource.MANUAL, null, expiresAt, actor.userId(), note, null);
		ProStatus after = entitlements.ownStatus(user.id());
		boolean mailed = notify && changed(before, after);
		if (changed(before, after)) {
			events.publishEvent(new com.vinhnq.api.pro.domain.ProGranted(user.id(), after.expiresAt()));
		}
		if (mailed) {
			mails.granted(user, before.isPro(), before.expiresAt(), after.expiresAt(), message);
		}
		Map<String, Object> detail = new HashMap<>();
		detail.put("user", user.id());
		detail.put("entitlement", id);
		detail.put("mailed", mailed);
		if (expiresOn != null) {
			detail.put("expiresOn", expiresOn.toString());
		}
		audit.record(actor.userId(), "pro.grant", "user:" + user.id(), detail);
		return new Granted(user, mailed);
	}

	/** Result of a direct Max grant: the member's Max end after it, and whether they were mailed. */
	public record MaxGranted(AppUser user, Instant maxUntil, boolean mailed) {
	}

	/**
	 * Gives {@code days} of Max by email, on top of the member's Pro (frozen meanwhile, then resumes), stacked after a
	 * running Max. Same rank rules, note and message as {@link #grant}. Allowed before the Max launch (staff test it).
	 */
	@Transactional
	public MaxGranted grantMax(Actor actor, String email, int days, String rawNote, String rawMessage, boolean notify) {
		if (email == null || email.isBlank()) {
			throw new InvalidInputException("email is required");
		}
		if (days < 1 || days > 366) {
			throw new InvalidInputException("days must be between 1 and 366");
		}
		AppUser user = users.findByEmail(email.strip().toLowerCase(Locale.ROOT))
			.orElseThrow(() -> new NotFoundException("No user with this email"));
		ProPolicy.checkCanManage(actor, user.id(), user.role().rank());
		String note = ProRules.note(rawNote);
		String message = ProRules.grantMessage(rawMessage);
		Instant maxUntil = entitlements.grantMax(user.id(), EntitlementSource.MANUAL, 0, days, null, actor.userId(),
				note);
		if (notify) {
			mails.maxGranted(user, maxUntil, entitlements.timeline(user.id()), message);
		}
		Map<String, Object> detail = new HashMap<>();
		detail.put("user", user.id());
		detail.put("tier", "MAX");
		detail.put("days", days);
		detail.put("maxUntil", maxUntil.toString());
		detail.put("mailed", notify);
		audit.record(actor.userId(), "pro.grant", "user:" + user.id(), detail);
		return new MaxGranted(user, maxUntil, notify);
	}

	/** The member's access now, every period of their ledger (newest first) and how often each was moved by Max. */
	public record Timeline(AccessTimeline now, List<Entitlement> periods, Map<Long, Integer> shifts) {
	}

	public static final int TIMELINE_LIMIT = 100;

	@Transactional(readOnly = true)
	public Timeline timeline(Actor actor, long userId) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		users.findById(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
		List<Entitlement> periods = entitlementRows.allFor(userId, TIMELINE_LIMIT);
		return new Timeline(entitlements.timeline(userId), periods,
				entitlementRows.shiftCounts(periods.stream().map(Entitlement::id).toList()));
	}

	/** The grant moved the end of the user's Pro (or started it). */
	private static boolean changed(ProStatus before, ProStatus after) {
		if (!before.isPro()) {
			return after.isPro();
		}
		if (before.expiresAt() == null) {
			return false;
		}
		return after.expiresAt() == null || after.expiresAt().isAfter(before.expiresAt());
	}

	@Transactional
	public int revoke(Actor actor, long userId, String rawReason) {
		AppUser user = users.findById(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
		ProPolicy.checkCanManage(actor, user.id(), user.role().rank());
		String reason = ProRules.note(rawReason);
		int revoked = entitlements.revokeAll(userId, actor.userId(), reason);
		if (revoked > 0) {
			Map<String, Object> detail = new HashMap<>();
			detail.put("count", revoked);
			if (reason != null) {
				detail.put("reason", reason);
			}
			audit.record(actor.userId(), "pro.revoke", "user:" + userId, detail);
			mails.revoked(user, reason);
		}
		return revoked;
	}

	public record ViewHistory(UserRef user, PageResult<QuestionView> page) {
	}

	@Transactional(readOnly = true)
	public ViewHistory views(Actor actor, long userId, int page, int size) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		AppUser user = users.findById(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
		PageResult<QuestionView> rows = new PageResult<>(views.history(userId, PageResult.offset(page, size), size),
				page, size, views.historyCount(userId));
		return new ViewHistory(new UserRef(user.id(), user.email(), user.name(), user.avatarUrl(), user.role().rank()),
				rows);
	}

	/**
	 * Open alerts first, then newest first. The cursor is {@code <open 1|0>:<id>}; a bare id (older clients, open
	 * alerts only) counts as open.
	 */
	@Transactional(readOnly = true)
	public KeysetPage<ProAlert> alerts(Actor actor, boolean openOnly, String cursor) {
		RbacPolicy.require(actor, Permission.ORDERS_VIEW);
		boolean beforeOpen = true;
		String id = cursor;
		if (cursor != null && cursor.contains(":")) {
			String[] parts = cursor.split(":", 2);
			if (!parts[0].equals("0") && !parts[0].equals("1")) {
				throw new InvalidInputException("Invalid cursor");
			}
			beforeOpen = parts[0].equals("1");
			id = parts[1];
		}
		return KeysetPage.of(views.alerts(openOnly, beforeOpen, KeysetPage.idCursor(id), KeysetPage.SIZE + 1),
				KeysetPage.SIZE, alert -> (alert.acknowledgedAt() == null ? "1:" : "0:") + alert.id());
	}

	@Transactional
	public void acknowledge(Actor actor, long id) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		if (!views.alertExists(id)) {
			throw new NotFoundException("No alert " + id);
		}
		if (views.acknowledge(id, actor.userId(), Instant.now())) {
			audit.record(actor.userId(), "pro.alert.ack", "pro_alert:" + id, Map.of());
		}
	}

}
