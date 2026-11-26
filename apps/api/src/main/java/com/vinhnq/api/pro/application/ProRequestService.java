package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.AdminRequest;
import com.vinhnq.api.pro.domain.EntitlementSource;
import com.vinhnq.api.pro.domain.KeysetPage;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.pro.domain.ProPolicy;
import com.vinhnq.api.pro.domain.ProRequest;
import com.vinhnq.api.pro.domain.ProRules;
import com.vinhnq.api.pro.domain.RequestStatus;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.RequestRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The free "Xin mở Pro" flow: members ask, admins with members.approve approve (MANUAL grant) or reject. */
@Service
public class ProRequestService {

	private final RequestRepository requests;

	private final EntitlementRepository locks;

	private final EntitlementService entitlements;

	private final UserService users;

	private final AuditService audit;

	private final ProMails mails;

	private final ProProperties properties;

	ProRequestService(RequestRepository requests, EntitlementRepository locks, EntitlementService entitlements,
			UserService users, AuditService audit, ProMails mails, ProProperties properties) {
		this.requests = requests;
		this.locks = locks;
		this.entitlements = entitlements;
		this.users = users;
		this.audit = audit;
		this.mails = mails;
		this.properties = properties;
	}

	@Transactional(readOnly = true)
	public Optional<ProRequest> latest(long userId) {
		return requests.latestFor(userId);
	}

	@Transactional
	public ProRequest submit(AppUser user, String rawGoal, String rawUrl, String locale) {
		String goal = ProRules.goal(rawGoal);
		String url = ProRules.profileUrl(rawUrl);
		locks.lockUser(user.id());
		if (entitlements.status(user.id()).isPro()) {
			throw new ProException(409, "already_pro", "You already have Pro");
		}
		if (requests.pendingFor(user.id()).isPresent()) {
			throw new ProException(409, "pro_request_open", "You already have a pending request");
		}
		if (requests.countSince(user.id(), Instant.now().minus(Duration.ofDays(1))) >= properties.requestsPerDay()) {
			throw new ProException(429, "rate_limited", "Too many requests today; try again tomorrow");
		}
		String lang = "en".equals(locale) ? "en" : "vi";
		long id = requests.insert(user.id(), goal, url, lang);
		mails.newRequest(user, goal, url);
		return requests.findById(id).orElseThrow();
	}

	@Transactional
	public void cancel(AppUser user) {
		ProRequest pending = requests.pendingFor(user.id())
			.orElseThrow(() -> new NotFoundException("No pending request"));
		requests.decide(pending.id(), RequestStatus.CANCELLED, user.id(), null, Instant.now());
	}

	@Transactional(readOnly = true)
	public KeysetPage<AdminRequest> page(Actor actor, RequestStatus status, String q, String cursor) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return KeysetPage.of(requests.page(status, q, KeysetPage.idCursor(cursor), KeysetPage.SIZE + 1),
				KeysetPage.SIZE, r -> r.request().id());
	}

	/** @param expiresOn last local day of Pro (inclusive), null = no end */
	@Transactional
	public ProRequest approve(Actor actor, long id, LocalDate expiresOn, String rawNote) {
		ProRequest request = requirePending(actor, id);
		String note = ProRules.note(rawNote);
		Instant expiresAt = endOfDay(expiresOn);
		if (!requests.decide(id, RequestStatus.APPROVED, actor.userId(), note, Instant.now())) {
			throw new ConflictException("The request was already decided");
		}
		locks.lockUser(request.userId());
		entitlements.grant(request.userId(), EntitlementSource.MANUAL, null, expiresAt, actor.userId(),
				note == null ? "request #" + id : note, null);
		Map<String, Object> detail = new HashMap<>();
		detail.put("user", request.userId());
		if (expiresOn != null) {
			detail.put("expiresOn", expiresOn.toString());
		}
		audit.record(actor.userId(), "pro.request.approve", "pro_request:" + id, detail);
		mails.approved(users.requireById(request.userId()), expiresAt);
		return requests.findById(id).orElseThrow();
	}

	@Transactional
	public ProRequest reject(Actor actor, long id, String rawReason) {
		ProRequest request = requirePending(actor, id);
		String reason = ProRules.note(rawReason);
		if (reason == null) {
			throw new InvalidInputException("reason is required");
		}
		if (!requests.decide(id, RequestStatus.REJECTED, actor.userId(), reason, Instant.now())) {
			throw new ConflictException("The request was already decided");
		}
		audit.record(actor.userId(), "pro.request.reject", "pro_request:" + id,
				Map.of("user", request.userId(), "reason", reason));
		mails.rejected(users.requireById(request.userId()), reason);
		return requests.findById(id).orElseThrow();
	}

	/** {@link #endOfDay} for the web layer. */
	public Instant endOfDayPublic(LocalDate day) {
		return endOfDay(day);
	}

	/** Start of the day after {@code day} in the site's zone (so Pro lasts through {@code day}). */
	Instant endOfDay(LocalDate day) {
		if (day == null) {
			return null;
		}
		Instant end = day.plusDays(1).atStartOfDay(properties.dayZone()).toInstant();
		if (!end.isAfter(Instant.now())) {
			throw new InvalidInputException("expiresAt must be today or later");
		}
		return end;
	}

	private ProRequest requirePending(Actor actor, long id) {
		ProRequest request = requests.findById(id).orElseThrow(() -> new NotFoundException("No request " + id));
		AppUser target = users.requireById(request.userId());
		ProPolicy.checkCanManage(actor, target.id(), target.role().rank());
		if (request.status() != RequestStatus.PENDING) {
			throw new ConflictException("The request is " + request.status().name().toLowerCase());
		}
		return request;
	}

}
