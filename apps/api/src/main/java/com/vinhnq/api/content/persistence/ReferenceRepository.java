package com.vinhnq.api.content.persistence;

import com.vinhnq.api.content.domain.QuestionReference;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** content_reference (V65): reference answers pushed by the web app. */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class ReferenceRepository {

	private final JdbcClient jdbc;

	/** {@code slug:lang} → hash of every stored reference (a few KB for ~1,400 rows). */
	public Map<String, String> hashes() {
		Map<String, String> result = new HashMap<>();
		jdbc.sql("select slug, lang, hash from content_reference")
			.query(rs -> {
				result.put(rs.getString("slug") + ":" + rs.getString("lang"), rs.getString("hash"));
			});
		return result;
	}

	public int upsert(List<QuestionReference> references) {
		int changed = 0;
		for (QuestionReference r : references) {
			changed += jdbc.sql("""
					insert into content_reference (slug, lang, hash, body, updated_at) values (:s, :l, :h, :b, now())
					on conflict (slug, lang) do update set hash = excluded.hash, body = excluded.body, updated_at = now()
					where content_reference.hash <> excluded.hash
					""")
				.param("s", r.slug())
				.param("l", r.lang())
				.param("h", r.hash())
				.param("b", r.body())
				.update();
		}
		return changed;
	}

	public Optional<String> body(String slug, String lang) {
		return jdbc.sql("select body from content_reference where slug = :s and lang = :l")
			.param("s", slug)
			.param("l", lang)
			.query(String.class)
			.optional();
	}

}
