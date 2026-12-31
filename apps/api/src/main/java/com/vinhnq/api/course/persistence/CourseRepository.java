package com.vinhnq.api.course.persistence;

import com.vinhnq.api.course.domain.Chapter;
import com.vinhnq.api.course.domain.ChapterUpload;
import com.vinhnq.api.course.domain.Course;
import com.vinhnq.api.course.domain.CourseFile;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Courses, chapters, zips, who bought them and how far each learner is (V90). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CourseRepository {

	/** {@code lessons}: only headings written as "## 3. Title", in order. */
	private static final String INFO = """
			c.number, c.title, c.summary, c.duration, c.free, c.published,
			array(select h.m[1] from regexp_matches(c.body, '^## [0-9]+[.] ([^\r\n]+)', 'gn') with ordinality as h(m, n)
			      order by h.n) as lessons""";

	private final JdbcClient jdbc;

	private final JsonMapper json;

	public Optional<Course> course(String slug) {
		return jdbc.sql("""
				select slug, title, plan_code, list_price_vnd, included_plans, planned_chapters from course
				where slug = :slug
				""")
			.param("slug", slug)
			.query((rs, n) -> new Course(rs.getString("slug"), rs.getString("title"), rs.getString("plan_code"),
					rs.getInt("list_price_vnd"), Arrays.asList((String[]) rs.getArray("included_plans").getArray()),
					rs.getInt("planned_chapters")))
			.optional();
	}

	/** At least one published chapter: the course can be read, so it can be sold. */
	public boolean published(String slug) {
		return jdbc.sql("select exists(select 1 from course_chapter where course = :slug and published)")
			.param("slug", slug)
			.query(Boolean.class)
			.single();
	}

	// --- chapters -------------------------------------------------------------------------------------------

	/** Every chapter in order, drafts too, without its text. */
	public List<Chapter.Info> chapters(String course) {
		List<CourseFile> files = jdbc
			.sql("select chapter, kind, name, size, sha256 from course_file where course = :course order by chapter, kind desc")
			.param("course", course)
			.query(CourseRepository::file)
			.list();
		return jdbc.sql("select " + INFO + "\nfrom course_chapter c where c.course = :course order by c.number")
			.param("course", course)
			.query((rs, n) -> info(rs, files))
			.list();
	}

	public Optional<Chapter> chapter(String course, int number) {
		List<CourseFile> files = jdbc.sql("""
				select chapter, kind, name, size, sha256 from course_file
				where course = :course and chapter = :number order by kind desc
				""").param("course", course).param("number", number).query(CourseRepository::file).list();
		return jdbc
			.sql("select " + INFO
					+ ", c.body, c.diagrams from course_chapter c where c.course = :course and c.number = :number")
			.param("course", course)
			.param("number", number)
			.query((rs, n) -> new Chapter(info(rs, files), rs.getString("body"),
					json.readValue(rs.getString("diagrams"), new TypeReference<Map<String, String>>() {
					})))
			.optional();
	}

	public void saveChapter(String course, ChapterUpload c, long by) {
		jdbc.sql("""
				insert into course_chapter (course, number, title, summary, duration, free, published, body, diagrams,
				                            updated_by)
				values (:course, :number, :title, :summary, :duration, :free, :published, :body,
				        cast(:diagrams as jsonb), :by)
				on conflict (course, number) do update set title = excluded.title, summary = excluded.summary,
				  duration = excluded.duration, free = excluded.free, published = excluded.published,
				  body = excluded.body, diagrams = excluded.diagrams, updated_at = now(), updated_by = excluded.updated_by
				""")
			.param("course", course)
			.param("number", c.number())
			.param("title", c.title())
			.param("summary", c.summary())
			.param("duration", c.duration())
			.param("free", c.free())
			.param("published", c.published())
			.param("body", c.body())
			.param("diagrams", json.writeValueAsString(c.diagrams()))
			.param("by", by)
			.update();
	}

	// --- files ----------------------------------------------------------------------------------------------

	public Optional<byte[]> content(String course, int chapter, CourseFile.Kind kind) {
		return jdbc
			.sql("select content from course_file where course = :course and chapter = :chapter and kind = :kind")
			.param("course", course)
			.param("chapter", chapter)
			.param("kind", kind.key())
			.query((rs, n) -> rs.getBytes("content"))
			.optional();
	}

	public void saveFile(String course, CourseFile f, byte[] content, long by) {
		jdbc.sql("""
				insert into course_file (course, chapter, kind, name, size, sha256, content, uploaded_by)
				values (:course, :chapter, :kind, :name, :size, :sha, :content, :by)
				on conflict (course, chapter, kind) do update set name = excluded.name, size = excluded.size,
				  sha256 = excluded.sha256, content = excluded.content, uploaded_at = now(),
				  uploaded_by = excluded.uploaded_by
				""")
			.param("course", course)
			.param("chapter", f.chapter())
			.param("kind", f.kind().key())
			.param("name", f.name())
			.param("size", f.size())
			.param("sha", f.sha256())
			.param("content", content)
			.param("by", by)
			.update();
	}

	// --- buyers and progress --------------------------------------------------------------------------------

	public boolean owns(long userId, String course) {
		return jdbc
			.sql("select exists (select 1 from course_entitlement where user_id = :userId and course = :course)")
			.param("userId", userId)
			.param("course", course)
			.query(Boolean.class)
			.single();
	}

	public void grant(long userId, String course, long orderId, Long by) {
		jdbc.sql("""
				insert into course_entitlement (user_id, course, order_id, granted_by)
				values (:userId, :course, :orderId, cast(:by as bigint)) on conflict (user_id, course) do nothing
				""")
			.param("userId", userId)
			.param("course", course)
			.param("orderId", orderId)
			.param("by", by)
			.update();
	}

	public List<Integer> done(long userId, String course) {
		return jdbc
			.sql("select chapter from course_progress where user_id = :userId and course = :course order by chapter")
			.param("userId", userId)
			.param("course", course)
			.query(Integer.class)
			.list();
	}

	public void setDone(long userId, String course, int chapter, boolean done) {
		String sql = done ? """
				insert into course_progress (user_id, course, chapter) values (:userId, :course, :chapter)
				on conflict (user_id, course, chapter) do nothing
				""" : "delete from course_progress where user_id = :userId and course = :course and chapter = :chapter";
		jdbc.sql(sql).param("userId", userId).param("course", course).param("chapter", chapter).update();
	}

	private static Chapter.Info info(ResultSet rs, List<CourseFile> files) throws SQLException {
		int number = rs.getInt("number");
		return new Chapter.Info(number, rs.getString("title"), rs.getString("summary"), rs.getString("duration"),
				rs.getBoolean("free"), rs.getBoolean("published"),
				Arrays.asList((String[]) rs.getArray("lessons").getArray()),
				files.stream().filter(f -> f.chapter() == number).toList());
	}

	private static CourseFile file(ResultSet rs, int n) throws SQLException {
		return new CourseFile(rs.getInt("chapter"), CourseFile.Kind.of(rs.getString("kind")).orElseThrow(),
				rs.getString("name"), rs.getInt("size"), rs.getString("sha256"));
	}

}
