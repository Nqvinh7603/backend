package com.vinhnq.api.board.application;

import com.vinhnq.api.board.domain.BoardImport;
import com.vinhnq.api.board.domain.BoardImport.ImportCard;
import com.vinhnq.api.board.domain.BoardImport.ImportItem;
import com.vinhnq.api.board.domain.BoardImport.ImportList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Starter boards. {@code study-6w}: a six-week interview study plan (Java core → Spring → SQL → system topics → mock
 * interviews) with the lists Tuần này / Hôm nay / Đang làm / Xong and one label per track.
 */
final class Templates {

	static final String BLANK = "blank";

	static final String STUDY_6W = "study-6w";

	private Templates() {
	}

	/** Label name → colour, created before the cards so each track keeps its colour. */
	static Map<String, String> studyLabels() {
		Map<String, String> labels = new LinkedHashMap<>();
		labels.put("Java", "orange");
		labels.put("Spring", "green");
		labels.put("SQL", "blue");
		labels.put("System", "purple");
		labels.put("PV", "red");
		return labels;
	}

	static BoardImport study(boolean english) {
		if (english) {
			return new BoardImport(null, null, List.of(
					new ImportList("This week", List.of(
							card("Java core: collections, equals/hashCode, generics", "Week 1–2. Read the posts, then answer the interview set out loud.", "Java",
									"Collections & HashMap internals", "equals / hashCode contract", "Generics & wildcards", "Streams & Optional"),
							card("Spring: IoC, AOP, transactions, Boot", "Week 3. Know what @Transactional really does (proxy, propagation, rollback).", "Spring",
									"Bean lifecycle & scopes", "AOP proxies", "@Transactional propagation", "Spring Boot auto-configuration"),
							card("SQL: indexes, joins, isolation levels", "Week 4. Practise on the SQL sandbox; explain EXPLAIN output.", "SQL",
									"B-tree index & covering index", "Joins & N+1", "Isolation levels & anomalies"))),
					new ImportList("Today", List.of(
							card("Concurrency, cache, messaging", "Week 5. Threads & locks, Redis caching patterns, Kafka basics.", "System",
									"synchronized vs Lock vs atomic", "Cache-aside & invalidation", "Kafka partitions & consumer groups"))),
					new ImportList("Doing", List.of(
							card("Mock interviews: 2 per week", "Week 6. Record yourself, review the weak answers, repeat.", "PV",
									"Mock interview #1", "Mock interview #2"))),
					new ImportList("Done", List.of())));
		}
		return new BoardImport(null, null, List.of(
				new ImportList("Tuần này", List.of(
						card("Java core: collections, equals/hashCode, generics", "Tuần 1–2. Đọc bài rồi trả lời to bộ câu phỏng vấn.", "Java",
								"Collections & HashMap bên trong", "Hợp đồng equals / hashCode", "Generics & wildcard", "Stream & Optional"),
						card("Spring: IoC, AOP, transaction, Boot", "Tuần 3. Hiểu @Transactional thật sự làm gì (proxy, propagation, rollback).", "Spring",
								"Vòng đời & scope của bean", "AOP proxy", "Propagation của @Transactional", "Auto-configuration của Spring Boot"),
						card("SQL: index, join, isolation level", "Tuần 4. Luyện trên SQL sandbox; giải thích được kết quả EXPLAIN.", "SQL",
								"B-tree index & covering index", "Join & N+1", "Isolation level & các hiện tượng"))),
				new ImportList("Hôm nay", List.of(
						card("Concurrency, cache, messaging", "Tuần 5. Thread & lock, các mẫu cache với Redis, Kafka căn bản.", "System",
								"synchronized vs Lock vs atomic", "Cache-aside & invalidation", "Partition & consumer group của Kafka"))),
				new ImportList("Đang làm", List.of(
						card("Phỏng vấn thử: 2 buổi mỗi tuần", "Tuần 6. Tự ghi âm, xem lại câu trả lời yếu, lặp lại.", "PV",
								"Phỏng vấn thử #1", "Phỏng vấn thử #2"))),
				new ImportList("Xong", List.of())));
	}

	private static ImportCard card(String title, String desc, String label, String... items) {
		return new ImportCard(title, desc, List.of(label), null,
				java.util.Arrays.stream(items).map(text -> new ImportItem(text, false)).toList());
	}

}
