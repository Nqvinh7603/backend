package com.vinhnq.api.settings.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.settings.domain.SiteBanner;
import com.vinhnq.api.settings.persistence.BannerRepository;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The site banner (admin: Hệ thống → Banner). The public read is one cached row (≤ 60 s, evicted by every edit);
 * the web caches it again on its side, so a page view costs no API call.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BannerService {

	public static final String CACHE = "site-banner";

	static final int LIST_LIMIT = 50;

	private final BannerRepository banners;

	private final AuditService audit;

	/** The active banner as stored (its time window is the caller's check), as a list of 0 or 1. */
	@Cacheable(cacheNames = CACHE, key = "'active'")
	@Transactional(readOnly = true)
	public List<SiteBanner> activeBanner() {
		return banners.active().stream().toList();
	}

	@Transactional(readOnly = true)
	public List<SiteBanner> list() {
		return banners.recent(LIST_LIMIT);
	}

	/** Activating it turns any other banner off. */
	@Transactional
	@CacheEvict(cacheNames = CACHE, allEntries = true)
	public SiteBanner create(long actorId, String textVi, String textEn, String link, Instant startsAt,
			Instant endsAt, boolean active) {
		String cleanLink = blankToNull(link);
		SiteBanner.validate(textVi, textEn, cleanLink, startsAt, endsAt);
		if (active) {
			banners.deactivateOthers(-1);
		}
		long id = banners.insert(textVi.strip(), textEn.strip(), cleanLink, startsAt, endsAt, active, actorId);
		audit.record(actorId, "banner.create", "site_banner:" + id, detail(cleanLink, active));
		return banners.find(id).orElseThrow();
	}

	@Transactional
	@CacheEvict(cacheNames = CACHE, allEntries = true)
	public SiteBanner update(long actorId, long id, String textVi, String textEn, String link, Instant startsAt,
			Instant endsAt, boolean active) {
		String cleanLink = blankToNull(link);
		SiteBanner.validate(textVi, textEn, cleanLink, startsAt, endsAt);
		if (active) {
			banners.deactivateOthers(id);
		}
		if (!banners.update(id, textVi.strip(), textEn.strip(), cleanLink, startsAt, endsAt, active, actorId)) {
			throw new NotFoundException("No banner " + id);
		}
		audit.record(actorId, "banner.update", "site_banner:" + id, detail(cleanLink, active));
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

	private static Map<String, Object> detail(String link, boolean active) {
		Map<String, Object> detail = new HashMap<>();
		detail.put("active", active);
		if (link != null) {
			detail.put("link", link);
		}
		return detail;
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

}
