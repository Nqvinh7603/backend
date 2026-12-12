package com.vinhnq.api.settings.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.settings.domain.BannerAudience;
import com.vinhnq.api.settings.domain.BannerAudienceConflictException;
import com.vinhnq.api.settings.domain.SiteBanner;
import com.vinhnq.api.settings.persistence.BannerRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The site banners (admin: Hệ thống → Banner), one per audience at a time (guests, free members, Pro, Max). The public
 * read is one cached list of the active rows (≤ 60 s, evicted by every edit); the web caches it again on its side and
 * picks the viewer's banner in the browser, so a page view costs no API call and pages stay shared-cacheable.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BannerService {

	public static final String CACHE = "site-banner";

	static final int LIST_LIMIT = 50;

	private final BannerRepository banners;

	private final AuditService audit;

	/** Every active banner as stored (time windows are the caller's check); at most one per audience at a time. */
	@Cacheable(cacheNames = CACHE, key = "'active'")
	@Transactional(readOnly = true)
	public List<SiteBanner> activeBanners() {
		return banners.active();
	}

	/** Of {@code active} (from {@link #activeBanners()}), the banner {@code audience} sees at {@code now}. */
	public static Optional<SiteBanner> showingTo(List<SiteBanner> active, BannerAudience audience, Instant now) {
		return active.stream().filter(b -> b.showsAt(now) && b.targets(audience)).findFirst();
	}

	@Transactional(readOnly = true)
	public List<SiteBanner> list() {
		return banners.recent(LIST_LIMIT);
	}

	/**
	 * {@code audiences} null or empty = everyone. Active while another active banner shares an audience in an
	 * overlapping window: 409 naming it.
	 */
	@Transactional
	@CacheEvict(cacheNames = CACHE, allEntries = true)
	public SiteBanner create(long actorId, String textVi, String textEn, String link, Instant startsAt,
			Instant endsAt, boolean active, Collection<BannerAudience> audiences) {
		String cleanLink = blankToNull(link);
		SiteBanner.validate(textVi, textEn, cleanLink, startsAt, endsAt);
		List<BannerAudience> targets = BannerAudience.normalize(audiences);
		if (active) {
			checkNoClash(-1, targets, startsAt, endsAt);
		}
		long id = banners.insert(textVi.strip(), textEn.strip(), cleanLink, startsAt, endsAt, active, targets,
				actorId);
		audit.record(actorId, "banner.create", "site_banner:" + id, detail(cleanLink, active, targets));
		return banners.find(id).orElseThrow();
	}

	@Transactional
	@CacheEvict(cacheNames = CACHE, allEntries = true)
	public SiteBanner update(long actorId, long id, String textVi, String textEn, String link, Instant startsAt,
			Instant endsAt, boolean active, Collection<BannerAudience> audiences) {
		String cleanLink = blankToNull(link);
		SiteBanner.validate(textVi, textEn, cleanLink, startsAt, endsAt);
		List<BannerAudience> targets = BannerAudience.normalize(audiences);
		if (active) {
			checkNoClash(id, targets, startsAt, endsAt);
		}
		if (!banners.update(id, textVi.strip(), textEn.strip(), cleanLink, startsAt, endsAt, active, targets,
				actorId)) {
			throw new NotFoundException("No banner " + id);
		}
		audit.record(actorId, "banner.update", "site_banner:" + id, detail(cleanLink, active, targets));
		return banners.find(id).orElseThrow();
	}

	@Transactional
	@CacheEvict(cacheNames = CACHE, allEntries = true)
	public void delete(long actorId, long id) {
		if (!banners.delete(id)) {
			throw new NotFoundException("No banner " + id);
		}
		audit.record(actorId, "banner.delete", "site_banner:" + id, Map.of());
	}

	/** Under the edit lock (held to commit): another active banner for one of {@code targets} overlapping in time. */
	private void checkNoClash(long selfId, List<BannerAudience> targets, Instant startsAt, Instant endsAt) {
		banners.lockForEdit();
		for (SiteBanner other : banners.active()) {
			if (other.id() == selfId) {
				continue;
			}
			Optional<BannerAudience> clash = other.clashWith(targets, startsAt, endsAt);
			if (clash.isPresent()) {
				throw new BannerAudienceConflictException(other, clash.get());
			}
		}
	}

	private static Map<String, Object> detail(String link, boolean active, List<BannerAudience> audiences) {
		Map<String, Object> detail = new HashMap<>();
		detail.put("active", active);
		detail.put("audiences", audiences.stream().map(Enum::name).toList());
		if (link != null) {
			detail.put("link", link);
		}
		return detail;
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

}
