package com.vinhnq.api.leveltest.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Code;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Conversion;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Detail;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Filter;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Levels;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Moment;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Page;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Question;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Range;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Row;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.Summary;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.TopicScore;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin.TopicStat;
import com.vinhnq.api.leveltest.domain.LevelTestArea;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.leveltest.persistence.LevelTestAdminRepository;
import com.vinhnq.api.leveltest.persistence.LevelTestAdminRepository.Counts;
import com.vinhnq.api.leveltest.persistence.LevelTestAdminRepository.Extra;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The admin view of the level test (11/12/2026): summary of a date range (Vietnam days), round-1 results per topic, the
 * filtered attempts list and one attempt in full. Opening an attempt is audited ({@value #AUDIT_ACTION}, target
 * {@code level_test_attempt:<id>}) like people.detail.view: it shows a member's answers and code.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class LevelTestAdminService {

	public static final String AUDIT_ACTION = "level_test.attempt.view";

	private final LevelTestAdminRepository admin;

	private final AuditService audit;

	/** [from, to] Vietnam days, both inclusive; null = open end. */
	public static Range range(LocalDate from, LocalDate to) {
		return new Range(from == null ? null : from.atStartOfDay(LevelTestRules.ZONE).toInstant(),
				to == null ? null : to.plusDays(1).atStartOfDay(LevelTestRules.ZONE).toInstant());
	}

	@Transactional(readOnly = true)
	public Summary summary(LocalDate from, LocalDate to) {
		Range range = range(from, to);
		Counts c = admin.counts(range);
		long[] conversion = admin.conversion(range, LevelTestAdmin.CONVERSION_DAYS);
		return new Summary(from, to, c.started(), c.finished(), LevelTestRules.percent((int) c.finished(), (int) c.started()),
				c.members(), round(c.averageScore()), new Levels(c.junior(), c.middle(), c.senior()),
				new Code(c.codeAttempts(), c.codeSubmitted(), c.codeAllPassed(),
						LevelTestRules.percent((int) c.codeAllPassed(), (int) c.codeAttempts()), round(c.codeAverage())),
				new Conversion(conversion[0], conversion[1],
						LevelTestRules.percent((int) conversion[1], (int) conversion[0])));
	}

	/**
	 * Every topic the test asks (the 14 of {@link LevelTestArea}), weakest first: lower percent right, then more answers;
	 * topics with no answer in the range go last.
	 */
	@Transactional(readOnly = true)
	public List<TopicStat> topics(LocalDate from, LocalDate to) {
		Map<String, TopicStat> found = admin.topics(range(from, to))
			.stream()
			.collect(Collectors.toMap(TopicStat::topic, Function.identity()));
		List<TopicStat> all = new ArrayList<>();
		for (LevelTestArea area : LevelTestArea.values()) {
			for (String topic : area.topics()) {
				TopicStat stat = found.remove(topic);
				all.add(stat != null ? new TopicStat(topic, area.key(), stat.answers(), stat.correct(), stat.percent(),
						stat.averageMillis()) : new TopicStat(topic, area.key(), 0, 0, 0, null));
			}
		}
		all.addAll(found.values());
		all.sort(Comparator.comparing((TopicStat t) -> t.answers() == 0)
			.thenComparingInt(TopicStat::percent)
			.thenComparing(TopicStat::answers, Comparator.reverseOrder())
			.thenComparing(TopicStat::topic));
		return all;
	}

	@Transactional(readOnly = true)
	public Page page(Filter filter, Long cursor, int offset, int size) {
		List<Row> rows = admin.page(filter, cursor, offset, size + 1);
		String next = rows.size() > size ? String.valueOf(rows.get(size - 1).id()) : null;
		return new Page(rows.size() > size ? rows.subList(0, size) : rows, next, admin.count(filter));
	}

	/** One attempt in full; audited in the same transaction. */
	@Transactional
	public Detail detail(long actorId, long attemptId) {
		Row row = admin.row(attemptId).orElseThrow(() -> new NotFoundException("No attempt " + attemptId));
		Extra extra = admin.extra(attemptId);
		List<Question> questions = admin.questions(attemptId);
		Detail detail = new Detail(row, extra.lang(), topicScores(questions), questions, extra.code(),
				timeline(row, extra), admin.prizes(attemptId));
		audit.record(actorId, AUDIT_ACTION, "level_test_attempt:" + attemptId, Map.of("user", row.userId()));
		return detail;
	}

	/** Round-1 result per topic inside one attempt, in the order the topics were first asked. */
	static List<TopicScore> topicScores(List<Question> questions) {
		Map<String, int[]> counts = new LinkedHashMap<>();
		Map<String, String> areas = new LinkedHashMap<>();
		for (Question q : questions) {
			int[] c = counts.computeIfAbsent(q.topic(), k -> new int[2]);
			areas.putIfAbsent(q.topic(), q.area());
			c[1]++;
			if (Boolean.TRUE.equals(q.correct())) {
				c[0]++;
			}
		}
		return counts.entrySet()
			.stream()
			.map(e -> new TopicScore(e.getKey(), areas.get(e.getKey()), e.getValue()[0], e.getValue()[1],
					LevelTestRules.percent(e.getValue()[0], e.getValue()[1])))
			.toList();
	}

	private static List<Moment> timeline(Row row, Extra extra) {
		List<Moment> moments = new ArrayList<>();
		moments.add(new Moment("started", row.startedAt()));
		moments.add(new Moment("mcqFinished", row.mcqFinishedAt()));
		moments.add(new Moment("codeStarted", extra.codeStartedAt()));
		moments.add(new Moment("finished", row.finishedAt()));
		moments.add(new Moment("shared", extra.sharedAt()));
		return moments.stream().filter(m -> Objects.nonNull(m.at())).toList();
	}

	private static Double round(Double value) {
		return value == null ? null : Math.round(value * 10) / 10.0;
	}

}
