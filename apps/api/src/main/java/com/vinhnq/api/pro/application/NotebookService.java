package com.vinhnq.api.pro.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.pro.domain.Notebook;
import com.vinhnq.api.pro.domain.NotebookGrant;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProRules;
import com.vinhnq.api.pro.persistence.EntitlementRepository;
import com.vinhnq.api.pro.persistence.NotebookRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import com.vinhnq.api.user.domain.AppUser;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Sổ tay": notebooks sold one by one for good, outside Pro and Max. Prices are notebook plans of the price list
 * ({@link PaymentService}); buying goes through the usual order / VietQR / webhook flow, whose confirm grants the
 * notebooks. This service answers who owns what, the catalog and admin grants.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class NotebookService {

	private final NotebookRepository notebooks;

	private final NotebookAccess access;

	private final PaymentService payments;

	private final EntitlementRepository locks;

	private final UserService users;

	private final AuditService audit;

	/**
	 * What this member owns. {@code comboPriceVnd}: what the combo costs them now (owned notebooks deducted), null when
	 * they own every notebook, there is no combo on sale or the catalog is hidden from them.
	 */
	public record Owned(List<String> notebooks, boolean all, Integer comboPriceVnd) {
	}

	/** The notebooks this member may read: the ones they bought or were given; the owner has every one. */
	@Transactional(readOnly = true)
	public Owned owned(long userId) {
		if (access.isOwner(userId)) {
			return new Owned(Notebook.ids(), true, null);
		}
		List<String> owned = notebooks.owned(userId).stream().filter(Notebook.ids()::contains).toList();
		Integer combo = access.visibleTo(userId) ? payments.comboPriceFor(userId).orElse(null) : null;
		return new Owned(owned, owned.containsAll(Notebook.ids()), combo);
	}

	/**
	 * The catalog (notebook plans on sale): the cached public list once launched, the live list for the owner before
	 * that. Empty = hidden from this caller ({@code userId} null = a guest).
	 */
	@Transactional(readOnly = true)
	public Optional<List<Plan>> catalog(Long userId) {
		if (access.launched()) {
			return Optional.of(payments.publicNotebookPlans());
		}
		return userId != null && access.isOwner(userId) ? Optional.of(payments.notebookPlans()) : Optional.empty();
	}

	/** Whether this member may see the catalog and order (launched, or the owner). */
	@Transactional(readOnly = true)
	public boolean visibleTo(long userId) {
		return access.visibleTo(userId);
	}

	/** Latest notebook grants for the admin (one member, or everyone), newest first. */
	public static final int ADMIN_LIMIT = 200;

	@Transactional(readOnly = true)
	public List<NotebookGrant> grants(Actor actor, Long userId) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		return notebooks.recent(userId, ADMIN_LIMIT);
	}

	/**
	 * An admin gives a notebook ({@link Notebook#ALL}: every one) for free, for good. Notebooks already owned are kept.
	 * @return the member and the notebooks granted by this call (empty when they already had them)
	 */
	public record Granted(long userId, String email, List<String> granted) {
	}

	@Transactional
	public Granted grant(Actor actor, String email, String notebook, String rawNote) {
		RbacPolicy.require(actor, Permission.MEMBERS_APPROVE);
		List<String> ids = Notebook.granted(notebook == null ? "" : notebook.strip());
		if (ids.isEmpty()) {
			throw new InvalidInputException("Unknown notebook " + notebook);
		}
		if (email == null || email.isBlank()) {
			throw new InvalidInputException("email is required");
		}
		AppUser user = users.findByEmail(email.strip().toLowerCase(Locale.ROOT))
			.orElseThrow(() -> new NotFoundException("No user with this email"));
		long userId = user.id();
		String note = ProRules.note(rawNote);
		locks.lockUser(userId);
		List<String> granted = notebooks.grant(userId, ids, "MANUAL", null, actor.userId(), note);
		Map<String, Object> detail = new HashMap<>();
		detail.put("user", userId);
		detail.put("notebook", notebook.strip());
		detail.put("granted", granted);
		if (note != null) {
			detail.put("note", note);
		}
		audit.record(actor.userId(), "notebook.grant", "user:" + userId, detail);
		return new Granted(userId, user.email(), granted);
	}

}
