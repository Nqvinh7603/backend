package com.vinhnq.api.admin.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.shared.domain.ForbiddenException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.security.AccountLookup;
import com.vinhnq.api.shared.security.Impersonation;
import com.vinhnq.api.shared.security.ImpersonationAudit;
import com.vinhnq.api.shared.security.ImpersonationRules;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Checks and audit rows of the owner's "sign in as this member" (the session switch itself is
 * {@code SessionImpersonation}). Every row has the owner as actor and {@code user:<member id>} as target:
 * {@code impersonation.start}, {@code impersonation.stop} (reason stop, expired or invalid) and
 * {@code impersonation.write} (method and path of each write or blocked attempt, never bodies).
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ImpersonationService implements ImpersonationAudit {

	public static final String START = "impersonation.start";

	public static final String STOP = "impersonation.stop";

	public static final String WRITE = "impersonation.write";

	public static final String STOPPED = "stop";

	private static final int MAX_PATH = 300;

	private final AccountLookup accounts;

	private final AuditService audit;

	/**
	 * @throws NotFoundException no such user
	 * @throws ForbiddenException the owner themselves, a disabled account, or any staff role (owner, admin, editor,
	 *     a custom role, or any permission at all)
	 */
	@Transactional
	public void start(long ownerId, long targetId) {
		if (ownerId == targetId) {
			throw new ForbiddenException("You cannot sign in as yourself");
		}
		AccountLookup.Account owner = accounts.find(ownerId).orElseThrow(() -> new ForbiddenException("Owner only"));
		if (!ImpersonationRules.isOwner(owner)) {
			throw new ForbiddenException("Owner only");
		}
		AccountLookup.Account target = accounts.find(targetId).orElseThrow(() -> new NotFoundException("User not found"));
		if (!target.active()) {
			throw new ForbiddenException("This account is disabled");
		}
		if (!ImpersonationRules.isEligibleTarget(target)) {
			throw new ForbiddenException("Only member accounts can be signed in as");
		}
		audit.record(ownerId, START, target(targetId),
				Map.of("ttlMinutes", Impersonation.TTL.toMinutes()));
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public void ended(Impersonation impersonation, String reason) {
		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("reason", reason);
		detail.put("startedAt", impersonation.startedAt().toString());
		audit.record(impersonation.ownerId(), STOP, target(impersonation.targetId()), detail);
	}

	@Override
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public void write(Impersonation impersonation, String method, String path, boolean blocked) {
		Map<String, Object> detail = new LinkedHashMap<>();
		detail.put("method", method);
		detail.put("path", path.length() > MAX_PATH ? path.substring(0, MAX_PATH) : path);
		detail.put("ownerId", impersonation.ownerId());
		detail.put("userId", impersonation.targetId());
		detail.put("blocked", blocked);
		audit.record(impersonation.ownerId(), WRITE, target(impersonation.targetId()), detail);
	}

	private static String target(long userId) {
		return "user:" + userId;
	}

}
