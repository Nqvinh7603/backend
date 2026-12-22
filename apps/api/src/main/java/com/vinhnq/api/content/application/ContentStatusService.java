package com.vinhnq.api.content.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.CatalogItem;
import com.vinhnq.api.content.domain.ContentKey;
import com.vinhnq.api.content.domain.ContentMatch;
import com.vinhnq.api.content.domain.ContentPage;
import com.vinhnq.api.content.domain.ContentQuery;
import com.vinhnq.api.content.domain.ContentRow;
import com.vinhnq.api.content.domain.FreeQuestion;
import com.vinhnq.api.content.domain.GroupFacet;
import com.vinhnq.api.content.domain.Lang;
import com.vinhnq.api.content.domain.PurgeUrls;
import com.vinhnq.api.content.domain.QuizQuestion;
import com.vinhnq.api.content.domain.StatusChange;
import com.vinhnq.api.content.domain.StatusOverride;
import com.vinhnq.api.content.domain.StatusSnapshot;
import com.vinhnq.api.content.domain.StudyQuestion;
import com.vinhnq.api.content.domain.Visibility;
import com.vinhnq.api.content.persistence.CdnPurgeRepository;
import com.vinhnq.api.content.persistence.ContentRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.config.AppProperties;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Status overrides of Markdown content. Stateless: every web instance reads {@link #snapshot()} (a few hundred bytes
 * per changed item) and compares its version to decide when to revalidate its own cache, so any number of API or web
 * replicas see the same state.
 */
@Service
public class ContentStatusService {

	public static final int MAX_CATALOG_ITEMS = 20_000;

	private final ContentRepository content;

	private final AuditService audit;

	private final CdnPurgeRepository purges;

	private final CdnProperties cdn;

	private final String baseUrl;

	ContentStatusService(ContentRepository content, AuditService audit, CdnPurgeRepository purges, CdnProperties cdn,
			AppProperties app) {
		this.content = content;
		this.audit = audit;
		this.purges = purges;
		this.cdn = cdn;
		this.baseUrl = app.baseUrl();
	}

	/** Version = revision (bumped by every edit) + number of schedules already due (grows as time passes). */
	@Transactional(readOnly = true)
	public StatusSnapshot snapshot() {
		ContentRepository.State state = content.state(Instant.now());
		return new StatusSnapshot(state.revision() + "." + state.due(), state.catalogHash(), content.allOverrides());
	}

	@Transactional(readOnly = true)
	public ContentPage page(Actor actor, ContentQuery query) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		return content.page(query, Instant.now());
	}

	@Transactional(readOnly = true)
	public List<GroupFacet> groups(Actor actor) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		return content.groups();
	}

	/** The item with its override rows (the admin preview banner on a hidden page asks this). */
	@Transactional(readOnly = true)
	public ContentRow item(Actor actor, ContentKey key) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		CatalogItem item = content.findItem(key).orElseThrow(() -> new NotFoundException("Unknown content: " + key.target()));
		Map<String, StatusOverride> languages = new HashMap<>();
		StatusOverride shared = null;
		for (StatusOverride row : content.overridesOf(key)) {
			if (Lang.BOTH.equals(row.lang())) {
				shared = row;
			}
			else {
				languages.put(row.lang(), row);
			}
		}
		return new ContentRow(item, shared, languages);
	}

	/**
	 * Applies one change to every item (bulk); one audit row per item. Items must be in the catalog. A row left with
	 * no field set is deleted, so "inherit everything" is the same as having no override.
	 */
	@Transactional
	public int apply(Actor actor, StatusChange change) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		requireKnown(change.items());
		for (ContentKey key : change.items()) {
			content.lock(key);
			StatusOverride current = content.find(key, change.lang()).orElse(null);
			Visibility status = change.status().applyTo(current == null ? null : current.status());
			Boolean featured = change.featured().applyTo(current == null ? null : current.featured());
			Instant publishAt = change.publishAt().applyTo(current == null ? null : current.publishAt());
			Access access = change.access().applyTo(current == null ? null : current.access());
			if (status == Visibility.HIDDEN && publishAt != null) {
				// Hiding an item drops its schedule: "hidden until X" is what a schedule already means.
				publishAt = null;
			}
			if (status == null && featured == null && publishAt == null && access == null) {
				content.delete(key, change.lang());
			}
			else {
				content.upsert(key, change.lang(), status, featured, publishAt, access, actor.userId());
			}
			audit.record(actor.userId(), "content.status.set", key.target(), change.auditDetail());
		}
		content.bumpRevision();
		enqueuePurge(change.items());
		return change.items().size();
	}

	/** Back to the Markdown frontmatter: deletes the overrides in {@code lang} ({@code null}: every language). */
	@Transactional
	public int reset(Actor actor, List<ContentKey> items, String lang) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		List<ContentKey> keys = List.copyOf(new LinkedHashSet<>(items == null ? List.of() : items));
		if (keys.isEmpty() || keys.size() > StatusChange.MAX_ITEMS) {
			throw new InvalidInputException("Choose between 1 and " + StatusChange.MAX_ITEMS + " items");
		}
		String scope = lang == null || lang.isBlank() || lang.equals("all") ? null : Lang.require(lang);
		int deleted = 0;
		for (ContentKey key : keys) {
			content.lock(key);
			deleted += content.delete(key, scope);
			Map<String, Object> detail = new LinkedHashMap<>();
			detail.put("lang", scope == null ? "all" : scope);
			audit.record(actor.userId(), "content.status.reset", key.target(), detail);
		}
		content.bumpRevision();
		enqueuePurge(keys);
		return deleted;
	}

	/**
	 * Cloudflare keeps public pages for guests: queue the item's URLs and the lists showing it, in this transaction,
	 * to be purged after {@code app.cdn.delay} (by then every web instance has revalidated).
	 */
	private void enqueuePurge(List<ContentKey> keys) {
		List<String> urls = PurgeUrls.forItems(baseUrl, keys, PurgeUrls.libraryPages(content.countPosts()));
		if (!urls.isEmpty()) {
			purges.enqueue(urls, Instant.now().plus(cdn.delay()));
		}
	}

	/** Scheduled publishes that fell due since the last check purge like an edit; returns how many items. */
	@Transactional
	public int enqueueDueSchedules() {
		Instant now = Instant.now();
		Instant since = content.lockScheduleCheck();
		List<ContentKey> due = content.publishedBetween(since, now);
		if (!due.isEmpty()) {
			enqueuePurge(due);
		}
		content.scheduleChecked(now);
		return due.size();
	}

	/** Questions every member reads in full right now (pool of the daily challenge; never a Pro question). */
	@Transactional(readOnly = true)
	public List<FreeQuestion> freeQuestions(Instant now) {
		return content.freeQuestions(now);
	}

	/** Questions the free level test may ask (any access, published, with a graded quiz). */
	@Transactional(readOnly = true)
	public List<QuizQuestion> quizQuestions(Instant now) {
		return content.quizQuestions(now);
	}

	/** Questions the interview prep plan may show (any access, never hidden or scheduled), in learning order. */
	@Transactional(readOnly = true)
	public List<StudyQuestion> studyQuestions(Instant now) {
		return content.studyQuestions(now);
	}

	/** Published questions only Pro Max opens. */
	@Transactional(readOnly = true)
	public int maxQuestionCount(Instant now) {
		return content.maxQuestionCount(now);
	}

	@Transactional(readOnly = true)
	public Optional<FreeQuestion> question(String slug) {
		return content.question(slug);
	}

	/** Questions and posts whose title is close to {@code title}: duplicate hints for reviewers. */
	@Transactional(readOnly = true)
	public List<ContentMatch> similarTitles(String title, double threshold, int limit) {
		return content.similarTitles(title, threshold, limit);
	}

	/** Whether the web app's catalog has a post with this slug (in either language). */
	@Transactional(readOnly = true)
	public boolean isPost(String slug) {
		return content.isPost(slug);
	}

	/** Whether the web app's catalog has this interview question under this topic (in either language). */
	@Transactional(readOnly = true)
	public boolean isQuestion(String topic, String slug) {
		return content.isQuestion(topic, slug);
	}

	/** The web app pushes its Markdown catalog when the stored hash differs; same hash is a no-op. */
	@Transactional
	public boolean syncCatalog(String hash, List<CatalogItem> items) {
		if (hash == null || hash.isBlank() || hash.length() > 64) {
			throw new InvalidInputException("hash is required (at most 64 characters)");
		}
		if (items.size() > MAX_CATALOG_ITEMS) {
			throw new InvalidInputException("Catalog too large");
		}
		Set<String> seen = new HashSet<>();
		for (CatalogItem item : items) {
			if (!seen.add(item.key().target())) {
				throw new InvalidInputException("Duplicate catalog item " + item.key().target());
			}
		}
		if (hash.equals(content.state(Instant.now()).catalogHash())) {
			return false;
		}
		content.replaceCatalog(hash, items);
		return true;
	}

	private void requireKnown(List<ContentKey> keys) {
		Set<ContentKey> known = content.existing(keys);
		List<String> missing = keys.stream().filter(k -> !known.contains(k)).map(ContentKey::target).toList();
		if (!missing.isEmpty()) {
			throw new NotFoundException("Unknown content: " + String.join(", ", missing.subList(0, Math.min(5, missing.size()))));
		}
	}

}
