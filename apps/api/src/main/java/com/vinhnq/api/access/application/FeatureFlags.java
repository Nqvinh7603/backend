package com.vinhnq.api.access.application;

import com.vinhnq.api.access.domain.Audience;
import com.vinhnq.api.access.domain.FeatureFlag;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.access.domain.FlagChanged;
import com.vinhnq.api.access.domain.FlagSetting;
import com.vinhnq.api.access.domain.Viewer;
import com.vinhnq.api.access.persistence.FeatureFlagRepository;
import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.ConflictException;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.Impersonation;
import java.time.Clock;
import java.util.Arrays;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.env.Environment;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The one place that decides whether a feature is on for a request: {@link #isEnabled(Flag, Authentication)}. Every
 * gate (API endpoints, {@code /api/auth/session} for the web proxy, {@code /api/me} for the menu) asks here.
 * <p>
 * Audiences are read from {@code feature_flag} through a small cache (cleared after each change commits; the 60 s TTL
 * bounds what another instance may still see). An env launch switch set to {@code true} pins its flag to the launch
 * audience and wins over the table, so a deploy that launched a feature cannot be undone from the UI by mistake.
 */
@Service
public class FeatureFlags {

	public static final String CACHE = "feature-flags";

	private static final String ALL = "all";

	private final FeatureFlagRepository flags;

	private final Viewers viewers;

	private final AuditService audit;

	private final ApplicationEventPublisher events;

	private final Clock clock;

	private final Cache cache;

	private final Set<Flag> pinnedByEnv;

	FeatureFlags(FeatureFlagRepository flags, Viewers viewers, AuditService audit, ApplicationEventPublisher events,
			Clock clock, CacheManager caches, Environment environment) {
		this.flags = flags;
		this.viewers = viewers;
		this.audit = audit;
		this.events = events;
		this.clock = clock;
		this.cache = Objects.requireNonNull(caches.getCache(CACHE), "cache " + CACHE);
		this.pinnedByEnv = Arrays.stream(Flag.values())
			.filter(f -> f.envProperty().map(p -> environment.getProperty(p, Boolean.class, false)).orElse(false))
			.collect(Collectors.toCollection(() -> EnumSet.noneOf(Flag.class)));
	}

	/** Whether this request (a guest when {@code authentication} is null or anonymous) may use the feature. */
	public boolean isEnabled(Flag flag, Authentication authentication) {
		return isEnabled(flag, viewers.of(authentication));
	}

	/** Whether this member may use the feature (for services that only know the user id). */
	public boolean isEnabledFor(Flag flag, long userId) {
		return isEnabled(flag, viewers.of(userId));
	}

	/** Every flag by its client key ({@code reviewPr}), for {@code /api/me} and the session check. */
	public Map<String, Boolean> forClient(Authentication authentication) {
		Viewer viewer = viewers.of(authentication);
		Map<String, Boolean> result = new LinkedHashMap<>();
		for (Flag flag : Flag.values()) {
			result.put(flag.clientKey(), isEnabled(flag, viewer));
		}
		return result;
	}

	/** Launched for everyone, guests included (public pages and prices may show it). */
	public boolean isOpenToEveryone(Flag flag) {
		return audienceOf(flag) == Audience.EVERYONE;
	}

	public Audience audienceOf(Flag flag) {
		if (pinnedByEnv.contains(flag)) {
			return flag.launchAudience();
		}
		FlagSetting setting = settings().get(flag);
		// No row (a flag added in code without its migration): closed, never open by accident.
		return setting == null ? Audience.OFF : setting.audience();
	}

	public List<FeatureFlag> list() {
		Map<Flag, FlagSetting> all = settings();
		return Arrays.stream(Flag.values()).filter(all::containsKey).map(f -> view(all.get(f))).toList();
	}

	/**
	 * Sets who sees a feature (audited). Refused when the audience makes no sense for the flag, or while an env switch
	 * pins it. Other modules hear about it through {@link FlagChanged}, in this transaction.
	 */
	@Transactional
	public FeatureFlag change(Actor actor, Flag flag, Audience audience, String note) {
		RbacPolicy.require(actor, Permission.FEATURES_MANAGE);
		if (!flag.allows(audience)) {
			throw new InvalidInputException("Audience " + audience + " is not available for " + flag.key());
		}
		if (pinnedByEnv.contains(flag)) {
			throw new ConflictException(flag.key() + " is pinned by " + flag.envVariable().orElse("env")
					+ "=true; remove it from the environment to manage the flag here");
		}
		FlagSetting before = flags.lock(flag).orElseThrow(() -> new ConflictException("No row for " + flag.key()));
		String cleanNote = note == null ? before.note() : note.strip();
		if (before.audience() == audience && before.note().equals(cleanNote)) {
			return view(before);
		}
		flags.update(flag, audience, cleanNote, actor.userId(), clock.instant());
		audit.record(actor.userId(), "feature.change", "feature:" + flag.key(),
				Map.of("before", before.audience().name(), "after", audience.name(), "note", cleanNote));
		AfterCommit.clear(cache);
		if (before.audience() != audience) {
			events.publishEvent(new FlagChanged(flag, before.audience(), audience, actor.userId()));
		}
		return view(flags.lock(flag).orElseThrow());
	}

	boolean isEnabled(Flag flag, Viewer viewer) {
		Audience audience = audienceOf(flag);
		if (audience == Audience.OFF) {
			return false;
		}
		// The owner acting as a member (always the owner: only OWNER impersonates) keeps a preview-able feature.
		if (flag.previewWhileImpersonating() && Impersonation.active()) {
			return true;
		}
		return audience.includes(viewer);
	}

	private Map<Flag, FlagSetting> settings() {
		return cache.get(ALL, flags::all);
	}

	private FeatureFlag view(FlagSetting setting) {
		boolean pinned = pinnedByEnv.contains(setting.flag());
		return new FeatureFlag(setting.flag(), pinned ? setting.flag().launchAudience() : setting.audience(),
				setting.audience(), pinned, setting.note(), setting.updatedByEmail(), setting.updatedAt());
	}

}
