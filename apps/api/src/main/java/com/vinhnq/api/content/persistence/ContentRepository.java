package com.vinhnq.api.content.persistence;

import com.vinhnq.api.content.domain.Access;
import com.vinhnq.api.content.domain.CatalogItem;
import com.vinhnq.api.content.domain.ContentCursor;
import com.vinhnq.api.content.domain.ContentMatch;
import com.vinhnq.api.content.domain.ContentKey;
import com.vinhnq.api.content.domain.ContentPage;
import com.vinhnq.api.content.domain.ContentQuery;
import com.vinhnq.api.content.domain.ContentRow;
import com.vinhnq.api.content.domain.ContentSort;
import com.vinhnq.api.content.domain.ContentType;
import com.vinhnq.api.content.domain.FreeQuestion;
import com.vinhnq.api.content.domain.GroupFacet;
import com.vinhnq.api.content.domain.Lang;
import com.vinhnq.api.content.domain.QuizQuestion;
import com.vinhnq.api.content.domain.ReferenceHit;
import com.vinhnq.api.content.domain.StatusOverride;
import com.vinhnq.api.content.domain.StudyQuestion;
import com.vinhnq.api.content.domain.Visibility;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Plain SQL (JdbcClient) rather than JPA: the admin table is a keyset query with optional filters over a join, and
 * the catalog sync is one batch. Every order has a matching index on {@code content_item}.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ContentRepository {

	/** Shared (both-language) effective values, as the filters see them. */
	private static final String EFF_STATUS = "coalesce(s.status, i.fm_status, 'published')";

	private static final String EFF_PUBLISH = "coalesce(s.publish_at, i.fm_publish_at)";

	/** Reference hits scoring under this share of the best hit are dropped (see {@link #searchReferences}). */
	static final double RELATIVE_CUTOFF = 0.45;

	private final JdbcClient jdbc;

	private final NamedParameterJdbcTemplate batch;

	// --- state ---------------------------------------------------------------------------------------------

	public void bumpRevision() {
		jdbc.sql("update content_state set revision = revision + 1 where id = 1").update();
	}

	public record State(long revision, String catalogHash, long due) {
	}

	/** {@code due}: overrides whose publish time has passed; it grows by itself as time goes by. */
	public State state(Instant now) {
		return jdbc.sql("""
				select revision, catalog_hash,
				       (select count(*) from content_status where publish_at <= :now) +
				       (select count(*) from content_item where fm_publish_at <= :now) as due
				from content_state where id = 1""")
			.param("now", Timestamp.from(now))
			.query((rs, n) -> new State(rs.getLong("revision"), rs.getString("catalog_hash"), rs.getLong("due")))
			.single();
	}

	/** Locks the state row (one schedule check at a time) and returns when schedules were last checked. */
	public Instant lockScheduleCheck() {
		return jdbc.sql("select schedule_checked_at from content_state where id = 1 for update")
			.query((rs, n) -> rs.getTimestamp(1).toInstant())
			.single();
	}

	public void scheduleChecked(Instant at) {
		jdbc.sql("update content_state set schedule_checked_at = :at where id = 1").param("at", Timestamp.from(at)).update();
	}

	/** Items with an override or frontmatter publish time in (from, to]. */
	public List<ContentKey> publishedBetween(Instant from, Instant to) {
		return jdbc.sql("""
				select content_type, slug from content_status where publish_at > :from and publish_at <= :to
				union
				select content_type, slug from content_item where fm_publish_at > :from and fm_publish_at <= :to""")
			.param("from", Timestamp.from(from))
			.param("to", Timestamp.from(to))
			.query((rs, n) -> new ContentKey(ContentType.fromKey(rs.getString(1)), rs.getString(2)))
			.list();
	}

	public long countPosts() {
		return jdbc.sql("select count(*) from content_item where content_type = 'post'").query(Long.class).single();
	}

	// --- overrides -----------------------------------------------------------------------------------------

	public List<StatusOverride> allOverrides() {
		return jdbc.sql("select s.*, null as email from content_status s order by s.content_type, s.slug, s.lang")
			.query(ContentRepository::override)
			.list();
	}

	public List<StatusOverride> overridesOf(ContentKey key) {
		return jdbc.sql("""
				select s.*, u.email from content_status s left join app_user u on u.id = s.updated_by
				where s.content_type = :type and s.slug = :slug order by s.lang""")
			.param("type", key.type().key())
			.param("slug", key.slug())
			.query(ContentRepository::override)
			.list();
	}

	public Optional<StatusOverride> find(ContentKey key, String lang) {
		return jdbc.sql("select s.*, null as email from content_status s where content_type = :type and slug = :slug and lang = :lang")
			.param("type", key.type().key())
			.param("slug", key.slug())
			.param("lang", lang)
			.query(ContentRepository::override)
			.optional();
	}

	/** Row lock so two admins changing the same item do not lose each other's fields. */
	public void lock(ContentKey key) {
		jdbc.sql("select pg_advisory_xact_lock(hashtext(:k))").param("k", key.target()).query((rs, n) -> 1).list();
	}

	public void upsert(ContentKey key, String lang, Visibility status, Boolean featured, Instant publishAt,
			Access access, long actorId) {
		jdbc.sql("""
				insert into content_status (content_type, slug, lang, status, featured, publish_at, access, updated_by, updated_at)
				values (:type, :slug, :lang, :status, :featured, :publishAt, :access, :actor, now())
				on conflict (content_type, slug, lang) do update set status = excluded.status,
				    featured = excluded.featured, publish_at = excluded.publish_at, access = excluded.access,
				    updated_by = excluded.updated_by, updated_at = now()""")
			.param("type", key.type().key())
			.param("slug", key.slug())
			.param("lang", lang)
			.param("status", status == null ? null : status.key())
			.param("featured", featured)
			.param("publishAt", publishAt == null ? null : Timestamp.from(publishAt))
			.param("access", access == null ? null : access.key())
			.param("actor", actorId)
			.update();
	}

	/** Deletes the override rows of {@code key} in {@code lang}, or in every language when {@code lang} is null. */
	public int delete(ContentKey key, String lang) {
		return jdbc.sql("delete from content_status where content_type = :type and slug = :slug and (:lang::text is null or lang = :lang)")
			.param("type", key.type().key())
			.param("slug", key.slug())
			.param("lang", lang)
			.update();
	}

	// --- catalog -------------------------------------------------------------------------------------------

	public Set<ContentKey> existing(List<ContentKey> keys) {
		if (keys.isEmpty()) {
			return Set.of();
		}
		List<String> targets = keys.stream().map(ContentKey::target).toList();
		return new HashSet<>(jdbc.sql("select content_type, slug from content_item where content_type || ':' || slug in (:targets)")
			.param("targets", targets)
			.query((rs, n) -> new ContentKey(ContentType.fromKey(rs.getString(1)), rs.getString(2)))
			.list());
	}

	/** Replaces the whole catalog (about a thousand rows) in the caller's transaction. */
	public void replaceCatalog(String hash, List<CatalogItem> items) {
		jdbc.sql("delete from content_item").update();
		MapSqlParameterSource[] rows = items.stream().map(ContentRepository::catalogParams).toArray(MapSqlParameterSource[]::new);
		batch.batchUpdate("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_status, fm_featured, fm_publish_at, fm_access, level, quiz_answer, ord)
				values (:type, :slug, :titleVi, :titleEn, :group, :groupLabel, :date, :sortTitle, :fmStatus, :fmFeatured,
				    :fmPublishAt, :fmAccess, :level, :quizAnswer, :ord)""", rows);
		jdbc.sql("update content_state set catalog_hash = :hash, catalog_at = now() where id = 1").param("hash", hash).update();
	}

	public Optional<CatalogItem> findItem(ContentKey key) {
		return jdbc.sql("select * from content_item where content_type = :type and slug = :slug")
			.param("type", key.type().key())
			.param("slug", key.slug())
			.query((rs, n) -> catalogItem(rs))
			.optional();
	}

	public List<GroupFacet> groups() {
		return jdbc.sql("""
				select content_type, group_key, min(group_label) as label, count(*) as n from content_item
				group by content_type, group_key order by content_type, min(group_label)""")
			.query((rs, n) -> new GroupFacet(ContentType.fromKey(rs.getString(1)), rs.getString(2), rs.getString(3), rs.getLong(4)))
			.list();
	}

	// --- admin table ---------------------------------------------------------------------------------------

	public ContentPage page(ContentQuery query, Instant now) {
		MapSqlParameterSource params = new MapSqlParameterSource().addValue("now", Timestamp.from(now));
		String where = filters(query, params);
		long total = batch.queryForObject("select count(*) from content_item i left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*' where "
				+ where, params, Long.class);

		String keyset = "";
		ContentCursor cursor = query.cursor();
		if (cursor != null) {
			params.addValue("cType", cursor.type().key()).addValue("cSlug", cursor.slug());
			switch (query.sort()) {
				case NEWEST -> {
					params.addValue("cValue", Timestamp.from(cursor.date()));
					keyset = " and (i.sort_date, i.content_type, i.slug) < (:cValue, :cType, :cSlug)";
				}
				case OLDEST -> {
					params.addValue("cValue", Timestamp.from(cursor.date()));
					keyset = " and (i.sort_date, i.content_type, i.slug) > (:cValue, :cType, :cSlug)";
				}
				case TITLE -> {
					params.addValue("cValue", cursor.value());
					keyset = " and (i.sort_title, i.content_type, i.slug) > (:cValue, :cType, :cSlug)";
				}
			}
		}
		String order = switch (query.sort()) {
			case NEWEST -> "i.sort_date desc, i.content_type desc, i.slug desc";
			case OLDEST -> "i.sort_date, i.content_type, i.slug";
			case TITLE -> "i.sort_title, i.content_type, i.slug";
		};
		params.addValue("limit", query.size() + 1).addValue("offset", query.offset());
		List<Object[]> rows = batch.query("""
				select i.*, s.content_type as s_type, s.status as s_status, s.featured as s_featured,
				       s.publish_at as s_publish_at, s.access as s_access, s.updated_at as s_updated_at, u.email as s_email
				from content_item i
				left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
				left join app_user u on u.id = s.updated_by
				where """ + " " + where + keyset + " order by " + order + " limit :limit offset :offset", params, (rs, n) -> {
			CatalogItem item = catalogItem(rs);
			StatusOverride shared = rs.getString("s_type") == null ? null
					: new StatusOverride(item.key().type(), item.key().slug(), Lang.BOTH, visibility(rs.getString("s_status")),
							(Boolean) rs.getObject("s_featured"), instant(rs, "s_publish_at"), access(rs.getString("s_access")),
							instant(rs, "s_updated_at"),
							rs.getString("s_email"));
			return new Object[] { item, shared };
		});

		boolean hasMore = rows.size() > query.size();
		List<Object[]> page = hasMore ? rows.subList(0, query.size()) : rows;
		Map<String, Map<String, StatusOverride>> languages = languageOverrides(
				page.stream().map(r -> ((CatalogItem) r[0]).key().target()).toList());
		List<ContentRow> items = new ArrayList<>();
		for (Object[] row : page) {
			CatalogItem item = (CatalogItem) row[0];
			items.add(new ContentRow(item, (StatusOverride) row[1], languages.getOrDefault(item.key().target(), Map.of())));
		}
		ContentCursor next = null;
		if (hasMore) {
			CatalogItem last = items.getLast().item();
			next = ContentCursor.after(query.sort(), last.date(), last.sortTitle(), last.key());
		}
		return new ContentPage(items, next, total);
	}

	private static String filters(ContentQuery query, MapSqlParameterSource params) {
		List<String> where = new ArrayList<>(List.of("true"));
		if (query.type() != null) {
			where.add("i.content_type = :type");
			params.addValue("type", query.type().key());
		}
		if (query.group() != null) {
			where.add("i.group_key = :group");
			params.addValue("group", query.group());
		}
		if (query.text() != null) {
			where.add("(i.sort_title like :text escape '\\' or lower(coalesce(i.title_en, '')) like :text escape '\\' or i.slug like :text escape '\\')");
			params.addValue("text", "%" + query.text().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
		}
		if ("vi".equals(query.lang())) {
			where.add("i.title_vi is not null");
		}
		else if ("en".equals(query.lang())) {
			where.add("i.title_en is not null");
		}
		if (query.access() != null) {
			where.add("coalesce(s.access, i.fm_access, case when i.content_type = 'post' then 'free' else 'pro' end) = :access");
			params.addValue("access", query.access().key());
		}
		if (query.status() != null) {
			where.add(switch (query.status()) {
				case "hidden" -> EFF_STATUS + " = 'hidden'";
				case "scheduled" -> EFF_STATUS + " <> 'hidden' and " + EFF_PUBLISH + " > :now";
				case "featured" -> "coalesce(s.featured, i.fm_featured)";
				case "overridden" -> "exists (select 1 from content_status x where x.content_type = i.content_type and x.slug = i.slug)";
				default -> {
					params.addValue("status", query.status());
					yield EFF_STATUS + " = :status and (" + EFF_PUBLISH + " is null or " + EFF_PUBLISH + " <= :now)";
				}
			});
		}
		return String.join(" and ", where);
	}

	private Map<String, Map<String, StatusOverride>> languageOverrides(List<String> targets) {
		if (targets.isEmpty()) {
			return Map.of();
		}
		Map<String, Map<String, StatusOverride>> result = new HashMap<>();
		jdbc.sql("""
				select s.*, u.email from content_status s left join app_user u on u.id = s.updated_by
				where s.lang <> '*' and s.content_type || ':' || s.slug in (:targets)""")
			.param("targets", targets)
			.query(ContentRepository::override)
			.list()
			.forEach(o -> result.computeIfAbsent(o.type().key() + ":" + o.slug(), k -> new HashMap<>()).put(o.lang(), o));
		return result;
	}

	/**
	 * Interview questions everyone may read in full (daily challenge pool): effective access free and published in both
	 * languages (shared override, else frontmatter; a per-language override that is not free / published excludes it),
	 * with a title in both languages. Ordered by slug.
	 */
	public List<FreeQuestion> freeQuestions(Instant now) {
		return jdbc.sql("""
				select i.slug, i.group_key, i.title_vi, i.title_en, i.level
				from content_item i
				left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
				where i.content_type = 'question' and i.title_vi is not null and i.title_en is not null
				  and coalesce(s.access, i.fm_access, 'pro') = 'free'
				  and %s = 'published'
				  and (%s is null or %s <= :now)
				  and not exists (select 1 from content_status x
				                  where x.content_type = 'question' and x.slug = i.slug and x.lang <> '*'
				                    and ((x.access is not null and x.access <> 'free')
				                      or (x.status is not null and x.status <> 'published')
				                      or (x.publish_at is not null and x.publish_at > :now)))
				order by i.slug
				""".formatted(EFF_STATUS, EFF_PUBLISH, EFF_PUBLISH))
			.param("now", Timestamp.from(now))
			.query((rs, n) -> new FreeQuestion(rs.getString("slug"), rs.getString("group_key"), rs.getString("title_vi"),
					rs.getString("title_en"), rs.getString("level")))
			.list();
	}

	/**
	 * Questions with a graded quiz that anyone may be asked in the free level test: published in both languages (same
	 * rules as {@link #freeQuestions}) whatever their access, with a title in both languages. Only slugs, levels and the
	 * right option leave this method; the quiz text stays in the web app. Ordered by slug.
	 */
	public List<QuizQuestion> quizQuestions(Instant now) {
		return jdbc.sql("""
				select i.slug, i.group_key, i.title_vi, i.title_en, i.level, i.quiz_answer,
				       coalesce(s.access, i.fm_access, 'pro') as access
				from content_item i
				left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
				where i.content_type = 'question' and i.title_vi is not null and i.title_en is not null
				  and i.quiz_answer is not null and i.level is not null
				  and %s = 'published'
				  and (%s is null or %s <= :now)
				  and not exists (select 1 from content_status x
				                  where x.content_type = 'question' and x.slug = i.slug and x.lang <> '*'
				                    and ((x.status is not null and x.status <> 'published')
				                      or (x.publish_at is not null and x.publish_at > :now)))
				order by i.slug
				""".formatted(EFF_STATUS, EFF_PUBLISH, EFF_PUBLISH))
			.param("now", Timestamp.from(now))
			.query((rs, n) -> new QuizQuestion(rs.getString("slug"), rs.getString("group_key"), rs.getString("title_vi"),
					rs.getString("title_en"), rs.getString("level"), Access.fromKey(rs.getString("access")),
					rs.getInt("quiz_answer")))
			.list();
	}

	/** Published questions only Pro Max opens (access {@code max}). */
	public int maxQuestionCount(Instant now) {
		return jdbc.sql("""
				select count(*)
				from content_item i
				left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
				where i.content_type = 'question' and coalesce(s.access, i.fm_access, 'pro') = 'max'
				  and %s in ('published', 'members') and (%s is null or %s <= :now)
				""".formatted(EFF_STATUS, EFF_PUBLISH, EFF_PUBLISH))
			.param("now", Timestamp.from(now))
			.query(Integer.class)
			.single();
	}

	/**
	 * Questions a member may be shown in the interview prep plan: titled in both languages, not hidden or scheduled
	 * (published or members-only, same per-language rules as {@link #freeQuestions}), whatever their access. Ordered by
	 * topic, then the learning order as the web app shows it ({@code ord}, level, slug).
	 */
	public List<StudyQuestion> studyQuestions(Instant now) {
		return jdbc.sql("""
				select i.slug, i.group_key, i.title_vi, i.title_en, i.level, i.ord,
				       coalesce(s.access, i.fm_access, 'pro') as access
				from content_item i
				left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
				where i.content_type = 'question' and i.title_vi is not null and i.title_en is not null
				  and %s in ('published', 'members')
				  and (%s is null or %s <= :now)
				  and not exists (select 1 from content_status x
				                  where x.content_type = 'question' and x.slug = i.slug and x.lang <> '*'
				                    and ((x.status is not null and x.status = 'hidden')
				                      or (x.publish_at is not null and x.publish_at > :now)))
				order by i.group_key,
				         i.ord nulls last,
				         case i.level when 'junior' then 0 when 'mid' then 1 when 'senior' then 2 else 3 end, i.slug
				""".formatted(EFF_STATUS, EFF_PUBLISH, EFF_PUBLISH))
			.param("now", Timestamp.from(now))
			.query((rs, n) -> new StudyQuestion(rs.getString("slug"), rs.getString("group_key"), rs.getString("title_vi"),
					rs.getString("title_en"), rs.getString("level"), (Integer) rs.getObject("ord", Integer.class),
					Access.fromKey(rs.getString("access"))))
			.list();
	}

	/**
	 * Published questions (same rules as {@link #studyQuestions}) relevant to the words of {@code tsquery}
	 * ({@code a | b | c}, plain words only) or whose title is close to {@code text}, best first. Accents are ignored on
	 * both sides ({@code f_unaccent}, V71). Score = 3 × title coverage (share of the query words' weight found in the
	 * title, each word weighted by how rare it is among titles, so "transactional" counts far more than "class") +
	 * full-text rank of the answer body (0..1) + title trigram similarity (0..1). Hits under {@link #RELATIVE_CUTOFF}
	 * of the best one are dropped: two good sources beat five noisy ones. Only the first {@code excerptChars} of each
	 * answer return.
	 */
	public List<ReferenceHit> searchReferences(String lang, String tsquery, String text, int limit, int excerptChars,
			Instant now) {
		return jdbc.sql("""
				with d as materialized (
				  select i.slug, i.group_key, t.title, coalesce(s.access, i.fm_access, 'pro') as access, r.body, r.tsv,
				         to_tsvector('simple', f_unaccent(t.title)) as ttsv
				  from content_reference r
				  join content_item i on i.content_type = 'question' and i.slug = r.slug
				  cross join lateral (select case when r.lang = 'en' then i.title_en else i.title_vi end as title) t
				  left join content_status s on s.content_type = i.content_type and s.slug = i.slug and s.lang = '*'
				  where r.lang = :lang and i.title_vi is not null and i.title_en is not null
				    and %s in ('published', 'members')
				    and (%s is null or %s <= :now)
				    and not exists (select 1 from content_status x
				                    where x.content_type = 'question' and x.slug = i.slug and x.lang <> '*'
				                      and ((x.status is not null and x.status = 'hidden')
				                        or (x.publish_at is not null and x.publish_at > :now)))
				),
				w as (
				  select distinct to_tsquery('simple', f_unaccent(x)) as q
				  from unnest(string_to_array(:words, ' ')) x where x <> ''
				),
				idf as (
				  select w.q, ln(1 + (select count(*) from d)::float8 / (1 + (select count(*) from d where d.ttsv @@ w.q))) as weight
				  from w
				),
				m as (
				  select d.slug, d.group_key, d.title, d.access, left(d.body, :chars) as excerpt, d.tsv @@ q.query as hit,
				         coalesce((select sum(idf.weight) from idf where d.ttsv @@ idf.q), 0)
				           / nullif((select sum(weight) from idf), 0) as title_cover,
				         ts_rank_cd(d.tsv, q.query, 32) as body_rank,
				         greatest(word_similarity(lower(f_unaccent(d.title)), lower(f_unaccent(:text))),
				                  similarity(lower(f_unaccent(d.title)), lower(f_unaccent(:text)))) as trig
				  from d
				  cross join (select to_tsquery('simple', f_unaccent(:tsq)) as query) q
				),
				scored as (
				  select m.*, 3 * coalesce(title_cover, 0) + body_rank + trig as score
				  from m
				  where hit or title_cover > 0 or trig >= 0.3
				)
				select slug, group_key, title, access, score, excerpt
				from (select scored.*, max(score) over () as top from scored) x
				where score >= :cutoff * top
				order by score desc, slug
				limit :limit
				""".formatted(EFF_STATUS, EFF_PUBLISH, EFF_PUBLISH))
			.param("lang", lang)
			.param("tsq", tsquery)
			.param("words", tsquery.replace(" | ", " "))
			.param("cutoff", RELATIVE_CUTOFF)
			.param("text", text)
			.param("chars", excerptChars)
			.param("limit", limit)
			.param("now", Timestamp.from(now))
			.query((rs, n) -> new ReferenceHit(rs.getString("slug"), rs.getString("group_key"), rs.getString("title"),
					Access.fromKey(rs.getString("access")), rs.getDouble("score"), rs.getString("excerpt")))
			.list();
	}

	/** Titles and topic of one question, whatever its access (a stored challenge keeps showing after a change). */
	public Optional<FreeQuestion> question(String slug) {
		return jdbc.sql("select slug, group_key, title_vi, title_en, level from content_item where content_type = 'question' and slug = :slug")
			.param("slug", slug)
			.query((rs, n) -> new FreeQuestion(rs.getString("slug"), rs.getString("group_key"), rs.getString("title_vi"),
					rs.getString("title_en"), rs.getString("level")))
			.optional();
	}

	public boolean isPost(String slug) {
		return jdbc.sql("select exists (select 1 from content_item where content_type = 'post' and slug = :slug)")
			.param("slug", slug)
			.query(Boolean.class)
			.single();
	}

	public boolean isQuestion(String topic, String slug) {
		return jdbc.sql("""
				select exists (select 1 from content_item
				               where content_type = 'question' and group_key = :topic and slug = :slug)
				""")
			.param("topic", topic)
			.param("slug", slug)
			.query(Boolean.class)
			.single();
	}

	/**
	 * Catalog items whose title (either language) is close to {@code title}: pg_trgm similarity on the lower-cased
	 * titles, or word_similarity when the short submitted title matches part of a longer catalog title. The catalog is a few thousand rows, so a scan is fine (no trigram index needed).
	 */
	public List<ContentMatch> similarTitles(String title, double threshold, int limit) {
		return jdbc.sql("""
				select content_type, slug, group_key, coalesce(title_vi, title_en) as title, score from (
				  select content_type, slug, group_key, title_vi, title_en,
				         greatest(coalesce(similarity(lower(title_vi), lower(:title)), 0),
				                  coalesce(similarity(lower(title_en), lower(:title)), 0),
				                  coalesce(word_similarity(lower(:title), lower(title_vi)), 0),
				                  coalesce(word_similarity(lower(:title), lower(title_en)), 0)) as score
				  from content_item) s
				where score >= :threshold
				order by score desc, slug
				limit :limit
				""")
			.param("title", title)
			.param("threshold", threshold)
			.param("limit", limit)
			.query((rs, n) -> new ContentMatch(ContentType.fromKey(rs.getString("content_type")), rs.getString("slug"),
					rs.getString("group_key"), rs.getString("title"), rs.getDouble("score")))
			.list();
	}

	// --- mapping -------------------------------------------------------------------------------------------

	private static MapSqlParameterSource catalogParams(CatalogItem item) {
		return new MapSqlParameterSource().addValue("type", item.key().type().key())
			.addValue("slug", item.key().slug())
			.addValue("titleVi", item.titleVi())
			.addValue("titleEn", item.titleEn())
			.addValue("group", item.group())
			.addValue("groupLabel", item.groupLabel())
			.addValue("date", Timestamp.from(item.date()))
			.addValue("sortTitle", item.sortTitle())
			.addValue("fmStatus", item.fmStatus() == null ? null : item.fmStatus().key())
			.addValue("fmFeatured", item.fmFeatured())
			.addValue("fmPublishAt", item.fmPublishAt() == null ? null : Timestamp.from(item.fmPublishAt()))
			.addValue("fmAccess", item.fmAccess() == null ? null : item.fmAccess().key())
			.addValue("level", item.level())
			.addValue("quizAnswer", item.quizAnswer())
			.addValue("ord", item.order());
	}

	private static CatalogItem catalogItem(ResultSet rs) throws SQLException {
		return new CatalogItem(new ContentKey(ContentType.fromKey(rs.getString("content_type")), rs.getString("slug")),
				rs.getString("title_vi"), rs.getString("title_en"), rs.getString("group_key"), rs.getString("group_label"),
				instant(rs, "sort_date"), visibility(rs.getString("fm_status")), rs.getBoolean("fm_featured"),
				instant(rs, "fm_publish_at"), access(rs.getString("fm_access")), rs.getString("level"),
				(Integer) rs.getObject("quiz_answer", Integer.class), (Integer) rs.getObject("ord", Integer.class));
	}

	private static StatusOverride override(ResultSet rs, int rowNum) throws SQLException {
		return new StatusOverride(ContentType.fromKey(rs.getString("content_type")), rs.getString("slug"),
				rs.getString("lang"), visibility(rs.getString("status")), (Boolean) rs.getObject("featured"),
				instant(rs, "publish_at"), access(rs.getString("access")), instant(rs, "updated_at"), rs.getString("email"));
	}

	private static Access access(String key) {
		return key == null ? null : Access.fromKey(key);
	}

	private static Visibility visibility(String key) {
		return key == null ? null : Visibility.fromKey(key);
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
