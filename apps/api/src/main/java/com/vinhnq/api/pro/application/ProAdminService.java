package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AdminMember;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.ProAlert;
import com.vinhnq.api.pro.domain.ProPolicy;
import com.vinhnq.api.pro.domain.ProRules;
import com.vinhnq.api.pro.domain.QuestionView;
import com.vinhnq.api.pro.domain.UserRef;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.ViewRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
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

	@Transactional(readOnly = true)
	public KeysetPage<AdminMember> members(Actor actor, String q, String cursor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return KeysetPage.of(entitlementRows.activePage(q, KeysetPage.idCursor(cursor), Instant.now(),
				KeysetPage.SIZE + 1), KeysetPage.SIZE, m -> m.entitlement().id());
	}

	/** @param expiresOn last local day of Pro (inclusive), null = no end */
	@Transactional
	public AppUser grant(Actor actor, String email, LocalDate expiresOn, String rawNote) {
		if (email == null || email.isBlank()) {
			throw new InvalidInputException("email is required");
		}
		AppUser user = users.findByEmail(email.strip().toLowerCase(Locale.ROOT))
			.orElseThrow(() -> new NotFoundException("No user with this email"));
		ProPolicy.checkCanManage(actor, user.id(), user.role().rank());
		String note = ProRules.note(rawNote);
		Instant expiresAt = requests.endOfDay(expiresOn);
		entitlementRows.lockUser(user.id());
		long id = entitlements.grant(user.id(), EntitlementSource.MANUAL, null, expiresAt, actor.userId(), note, null);
		Map<String, Object> detail = new HashMap<>();
		detail.put("user", user.id());
		detail.put("entitlement", id);
		if (expiresOn != null) {
			detail.put("expiresOn", expiresOn.toString());
		}
		audit.record(actor.userId(), "pro.grant", "user:" + user.id(), detail);
		mails.approved(user, entitlements.status(user.id()).expiresAt());
		return user;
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

	public record ViewHistory(UserRef user, KeysetPage<QuestionView> page) {
	}

	@Transactional(readOnly = true)
	public ViewHistory views(Actor actor, long userId, String cursor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		AppUser user = users.findById(userId).orElseThrow(() -> new NotFoundException("No user " + userId));
		Instant before = null;
		if (cursor != null && !cursor.isBlank()) {
			try {
				long micros = Long.parseLong(cursor);
				before = Instant.ofEpochSecond(Math.floorDiv(micros, 1_000_000L), Math.floorMod(micros, 1_000_000L) * 1000L);
			}
			catch (NumberFormatException ex) {
				throw new InvalidInputException("Invalid cursor");
			}
		}
		KeysetPage<QuestionView> page = KeysetPage.of(views.history(userId, before, KeysetPage.SIZE + 1),
				KeysetPage.SIZE, v -> v.firstAt().getEpochSecond() * 1_000_000L + v.firstAt().getNano() / 1000);
		return new ViewHistory(new UserRef(user.id(), user.email(), user.name(), user.avatarUrl(), user.role().rank()),
				page);
	}

	/**
	 * Open alerts first, then newest first. The cursor is {@code <open 1|0>:<id>}; a bare id (older clients, open
	 * alerts only) counts as open.
	 */
	@Transactional(readOnly = true)
	public KeysetPage<ProAlert> alerts(Actor actor, boolean openOnly, String cursor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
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
