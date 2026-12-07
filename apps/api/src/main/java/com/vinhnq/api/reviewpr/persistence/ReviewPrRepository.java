package com.vinhnq.api.reviewpr.persistence;

import com.vinhnq.api.reviewpr.domain.ReviewGrader;
import com.vinhnq.api.reviewpr.domain.ReviewProgress;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** review_pr_attempt: one row per graded submission (V38). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReviewPrRepository {

	private final JdbcClient jdbc;

	public void save(long userId, String slug, ReviewGrader.Result result) {
		jdbc.sql("""
				insert into review_pr_attempt (user_id, slug, score, found, partial, missed, false_positives)
				values (:user, :slug, :score, :found, :partial, :missed, :fp)
				""")
			.param("user", userId)
			.param("slug", slug)
			.param("score", result.score())
			.param("found", result.found())
			.param("partial", result.partial())
			.param("missed", result.missed())
			.param("fp", result.falsePositives())
			.update();
	}

	/** Slug → progress, only for exercises the member has submitted at least once. */
	public Map<String, ReviewProgress> progress(long userId) {
		Map<String, ReviewProgress> out = new LinkedHashMap<>();
		jdbc.sql("""
				select slug, count(*) as attempts, max(score) as best, max(created_at) as last_at
				from review_pr_attempt where user_id = :user group by slug
				""").param("user", userId).query(rs -> {
			Timestamp last = rs.getTimestamp("last_at");
			out.put(rs.getString("slug"),
					new ReviewProgress(rs.getInt("attempts"), rs.getInt("best"), last == null ? null : last.toInstant()));
		});
		return out;
	}

}
