package com.vinhnq.api.course.persistence;

import com.vinhnq.api.course.domain.Learners;
import com.vinhnq.api.course.domain.Learners.Via;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Who joined which course (V98), and the counts the admin screen shows. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class EnrollmentRepository {

	private static final String FILTER = """
			from course_enrollment e join app_user u on u.id = e.user_id
			where (cast(:course as text) is null or e.course = :course)
			  and (cast(:via as text) is null or e.via = :via)
			  and (:q = '' or strpos(lower(f_unaccent(coalesce(u.name, '') || ' ' || u.email)), lower(f_unaccent(:q))) > 0)
			""";

	private final JdbcClient jdbc;

	public boolean joined(long userId, String course) {
		return jdbc.sql("select exists (select 1 from course_enrollment where user_id = :userId and course = :course)")
			.param("userId", userId)
			.param("course", course)
			.query(Boolean.class)
			.single();
	}

	/** Joining twice keeps the first date. {@code via} only moves up: a trial can become Max or bought, never back. */
	public void join(long userId, String course, Via via) {
		jdbc.sql("""
				insert into course_enrollment as e (user_id, course, via) values (:userId, :course, :via)
				on conflict (user_id, course) do update set via = excluded.via
				where e.via <> excluded.via and e.via <> 'BOUGHT' and excluded.via <> 'TRIAL'
				""").param("userId", userId).param("course", course).param("via", via.name()).update();
	}

	/** The chapter a learner opened last; at most one write a minute while they stay on it. */
	public void read(long userId, String course, int chapter) {
		jdbc.sql("""
				update course_enrollment set last_chapter = :chapter, last_read_at = now()
				where user_id = :userId and course = :course
				  and (last_chapter is distinct from :chapter or last_read_at < now() - interval '1 minute')
				""").param("userId", userId).param("course", course).param("chapter", chapter).update();
	}

	/** Members who joined, trials and staff left out. */
	public int count(String course) {
		return jdbc.sql("select count(*) from course_enrollment where course = :course and via not in ('TRIAL', 'STAFF')")
			.param("course", course)
			.query(Integer.class)
			.single();
	}

	public List<Learners.Stats> stats() {
		return jdbc.sql("""
				with chapters as (
				  select course, count(*) as n from course_chapter where published group by course
				), learners as (
				  select e.course, e.via, e.joined_at, coalesce(p.done, 0) as done
				  from course_enrollment e
				  left join (
				    select p.user_id, p.course, count(*) as done
				    from course_progress p
				    join course_chapter c on c.course = p.course and c.number = p.chapter and c.published
				    group by p.user_id, p.course
				  ) p on p.user_id = e.user_id and p.course = e.course
				  where e.via <> 'STAFF'
				)
				select c.slug, c.title, c.plan_code is null as free, coalesce(ch.n, 0) as chapters,
				       count(l.course) filter (where l.via <> 'TRIAL') as joined,
				       count(l.course) filter (where l.via <> 'TRIAL' and l.joined_at > now() - interval '7 days') as joined_7d,
				       count(l.course) filter (where l.via = 'BOUGHT') as bought,
				       count(l.course) filter (where l.via = 'MAX') as max,
				       count(l.course) filter (where l.via = 'TRIAL') as trial,
				       count(l.course) filter (where l.done > 0) as started,
				       count(l.course) filter (where l.done > 0 and l.done >= ch.n) as finished
				from course c
				left join chapters ch on ch.course = c.slug
				left join learners l on l.course = c.slug
				group by c.slug, c.title, c.plan_code, ch.n
				order by c.slug
				""")
			.query((rs, n) -> new Learners.Stats(rs.getString("slug"), rs.getString("title"), rs.getBoolean("free"),
					rs.getInt("chapters"), rs.getInt("joined"), rs.getInt("joined_7d"), rs.getInt("bought"), rs.getInt("max"),
					rs.getInt("trial"), rs.getInt("started"), rs.getInt("finished")))
			.list();
	}

	/** Newest first. {@code course}, {@code via} null = any; {@code q} empty = everyone, else part of the name or email. */
	public List<Learners.Row> learners(String course, Via via, String q, long offset, int size) {
		return filter("""
				select u.id, u.name, u.email, e.course, e.via, e.joined_at, e.last_chapter, e.last_read_at,
				       (select count(*) from course_progress p
				        join course_chapter c on c.course = p.course and c.number = p.chapter and c.published
				        where p.user_id = e.user_id and p.course = e.course) as done,
				       (select count(*) from course_chapter c where c.course = e.course and c.published) as chapters
				""" + FILTER + " order by e.joined_at desc, e.user_id desc, e.course limit :size offset :offset", course, via, q)
			.param("size", size)
			.param("offset", offset)
			.query(EnrollmentRepository::row)
			.list();
	}

	public long total(String course, Via via, String q) {
		return filter("select count(*) " + FILTER, course, via, q).query(Long.class).single();
	}

	private JdbcClient.StatementSpec filter(String sql, String course, Via via, String q) {
		return jdbc.sql(sql).param("course", course).param("via", via == null ? null : via.name()).param("q", q);
	}

	private static Learners.Row row(ResultSet rs, int n) throws SQLException {
		return new Learners.Row(rs.getLong("id"), rs.getString("name"), rs.getString("email"), rs.getString("course"),
				Via.valueOf(rs.getString("via")), instant(rs, "joined_at"), rs.getInt("done"), rs.getInt("chapters"),
				rs.getObject("last_chapter", Integer.class), instant(rs, "last_read_at"));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
