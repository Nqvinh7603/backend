package com.vinhnq.api.content;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import com.vinhnq.api.content.application.ContentReferences;
import com.vinhnq.api.content.domain.ReferenceHit;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * "Hỏi Otto" retrieval on real Postgres: titles outweigh bodies, rare words outweigh common ones, accents are ignored
 * and weak matches are dropped. Seeds look like the prod hits that buried the self-invocation question (13/12/2026).
 */
class ReferenceSearchTest extends IntegrationTestSupport {

	@Autowired
	ContentReferences references;

	private String id;

	@BeforeEach
	void seed() {
		// Ranking is relative (title-word rarity across all references, hits under a share of the best one dropped,
		// top 5 only), so rows other test classes left in this shared database would move it: rank over our own rows.
		jdbc.update("delete from content_reference");
		id = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
		question("self", "Những cạm bẫy của @Transactional: self-invocation, checked exception, readOnly và timeout?",
				"Spring bọc bean bằng proxy. Method khác trong cùng class gọi method @Transactional qua this, không qua"
						+ " proxy, nên transaction không chạy (self-invocation).");
		question("mybatis", "MyBatis chạy trong @Transactional của Spring thế nào? SqlSessionTemplate làm gì?",
				"SqlSessionTemplate lấy SqlSession gắn với transaction hiện tại; gọi mapper trong cùng class vẫn chạy"
						+ " chung transaction.");
		question("async", "@Async trong Spring có những bẫy nào?",
				"@Async cũng đi qua proxy: self-invocation trong cùng class làm @Async không chạy.");
		question("object", "Class, object và constructor khác nhau thế nào?",
				"Class là bản thiết kế, object là thể hiện; constructor chạy khi gọi new.");
		question("init", "Thứ tự khởi tạo object trong Java?",
				"Static block, instance initializer rồi constructor; constructor của class cha chạy trước.");
		question("loading", "Một class được nạp thế nào? Parent delegation là gì?",
				"ClassLoader nạp class theo parent delegation: gọi loadClass của cha trước.");
	}

	@AfterEach
	void cleanUp() {
		jdbc.update("delete from content_reference where slug like ?", "ref-%-" + id);
		jdbc.update("delete from content_item where content_type = 'question' and slug like ?", "ref-%-" + id);
	}

	@Test
	void givenTheSelfInvocationQuestion_whenSearching_thenItRanksFirstAndUnrelatedHitsAreDropped() {
		List<String> slugs = search("Transactional gọi trong cùng class sao không chạy?");

		assertThat(slugs).first().isEqualTo(slug("self"));
		assertThat(slugs).doesNotContain(slug("async"), slug("object"), slug("init"), slug("loading"));
	}

	@Test
	void givenTheSameQuestionWithoutAccents_whenSearching_thenTheSameAnswerRanksFirst() {
		List<String> slugs = search("@Transactional goi trong cung class sao khong chay");

		assertThat(slugs).first().isEqualTo(slug("self"));
		assertThat(slugs).doesNotContain(slug("object"), slug("init"), slug("loading"));
	}

	@Test
	void givenATitleWord_whenSearching_thenTheTitledQuestionBeatsBodiesThatOnlyMentionIt() {
		List<String> slugs = search("SqlSessionTemplate là gì?");

		assertThat(slugs).containsExactly(slug("mybatis"));
	}

	private List<String> search(String text) {
		return references.search(text, "vi", 5, 200, Instant.now())
			.stream()
			.map(ReferenceHit::slug)
			.filter(s -> s.endsWith(id))
			.toList();
	}

	private String slug(String name) {
		return "ref-" + name + "-" + id;
	}

	private void question(String name, String title, String body) {
		jdbc.update("""
				insert into content_item (content_type, slug, title_vi, title_en, group_key, group_label, sort_date,
				    sort_title, fm_access, level)
				values ('question', ?, ?, ?, 'ref-search', 'ref-search', 'epoch', ?, 'free', 'junior')""", slug(name),
				title, title, title);
		jdbc.update("insert into content_reference (slug, lang, hash, body) values (?, 'vi', 'h', ?)", slug(name), body);
	}

}
