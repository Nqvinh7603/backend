package com.vinhnq.api.dossier.application;

import com.vinhnq.api.dossier.domain.DossierContent;
import com.vinhnq.api.dossier.domain.DossierLimitException;
import com.vinhnq.api.dossier.domain.DossierLimits;
import com.vinhnq.api.dossier.domain.DossierReadOnlyException;
import com.vinhnq.api.dossier.domain.DossierViews.Dossier;
import com.vinhnq.api.dossier.domain.DossierViews.DossierList;
import com.vinhnq.api.dossier.domain.DossierViews.SaveOutcome;
import com.vinhnq.api.dossier.persistence.DossierRepository;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A member's private project dossiers. Someone else's id is a 404 (never 403), so ids leak nothing. Plan rules: without
 * Pro a member creates 1 dossier, with Pro up to 20. When Pro ends nothing is deleted: every dossier stays readable and
 * only the newest one (by creation) stays editable; deleting is always allowed.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class DossierService {

	private final DossierRepository dossiers;

	private final ProAccess pro;

	@Transactional(readOnly = true)
	public DossierList list(long userId) {
		boolean isPro = pro.isPro(userId);
		Optional<Long> newest = dossiers.newestId(userId);
		var items = dossiers.list(userId, DossierLimits.PRO_DOSSIERS)
			.stream()
			.map(d -> d.withReadOnly(!isPro && newest.map(id -> id != d.id()).orElse(false)))
			.toList();
		return new DossierList(items, DossierLimits.cap(isPro), isPro);
	}

	@Transactional(readOnly = true)
	public Dossier get(long userId, long id) {
		Dossier dossier = dossiers.find(userId, id).orElseThrow(DossierService::notFound);
		return dossier.withReadOnly(isReadOnly(userId, id));
	}

	@Transactional
	public Dossier create(long userId, String rawTitle, DossierContent content) {
		String title = title(rawTitle);
		dossiers.lockUser(userId);
		boolean isPro = pro.isPro(userId);
		if (dossiers.count(userId) >= DossierLimits.cap(isPro)) {
			throw new DossierLimitException(isPro ? "Pro keeps up to " + DossierLimits.PRO_DOSSIERS + " dossiers"
					: "The free plan keeps " + DossierLimits.FREE_DOSSIERS + " dossier; Pro keeps more");
		}
		long id = dossiers.insert(userId, title, content);
		return dossiers.find(userId, id).orElseThrow();
	}

	/** Saves only if {@code baseVersion} is still current; otherwise returns what is stored so the client can reload. */
	@Transactional
	public SaveOutcome save(long userId, long id, long baseVersion, String rawTitle, DossierContent content) {
		String title = title(rawTitle);
		Dossier current = dossiers.find(userId, id).orElseThrow(DossierService::notFound);
		if (isReadOnly(userId, id)) {
			throw new DossierReadOnlyException(
					"Pro has ended: older dossiers are read-only, only the newest one can be edited");
		}
		if (current.version() != baseVersion || !dossiers.updateIfVersion(userId, id, baseVersion, title, content)) {
			return new SaveOutcome.Conflict(dossiers.find(userId, id).orElseThrow(DossierService::notFound));
		}
		return new SaveOutcome.Saved(dossiers.find(userId, id).orElseThrow());
	}

	@Transactional
	public void delete(long userId, long id) {
		if (!dossiers.delete(userId, id)) {
			throw notFound();
		}
	}

	private boolean isReadOnly(long userId, long id) {
		return !pro.isPro(userId) && dossiers.newestId(userId).map(newest -> newest != id).orElse(false);
	}

	private static String title(String raw) {
		String value = raw == null ? "" : raw.strip();
		if (value.isEmpty() || value.length() > DossierLimits.TITLE_MAX) {
			throw new InvalidInputException("Title must be 1 to " + DossierLimits.TITLE_MAX + " characters");
		}
		return value;
	}

	private static NotFoundException notFound() {
		return new NotFoundException("Dossier not found");
	}

}
