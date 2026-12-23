package com.vinhnq.api.studyplan.domain;

import com.vinhnq.api.studyplan.domain.StudyPlan.Item;
import com.vinhnq.api.studyplan.domain.StudyPlan.Kind;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * How a prep plan is laid out (no AI, no randomness: the same inputs give the same plan).
 * <ul>
 * <li>{@value #MIN_DAYS}-{@value #MAX_DAYS} days, day 1 = today, the last day = the eve of the interview.</li>
 * <li>Up to {@value #QUESTIONS_PER_DAY} questions a day (about 5 minutes each) plus at most one notebook page (about
 * 10 minutes): 30-45 minutes a day.</li>
 * <li>Topics: the member's focus topics, else every topic the level test covers. Weak topics of the latest level test
 * come first and get {@value #WEAK_WEIGHT} questions per round, the others one, round after round until the budget
 * ({@code days x }{@value #QUESTIONS_PER_DAY}) is spent; fewer days keep only the first questions of each topic.</li>
 * <li>Inside a topic questions keep the learning order (easy to hard) of the pool; a question of a level outside the
 * target level is skipped.</li>
 * <li>Questions are laid out topic by topic (weak first), the same number each day (rounded up, so a small pool
 * leaves the last days free for review); each day starts with the notebook page of one of its topics, never the same
 * page twice.</li>
 * <li>A caller may bring its own list instead (the questions a job ad asks for, 23/12/2026): it is kept in its order
 * and only split into days, see {@link #layOutChosen}.</li>
 * </ul>
 */
public final class StudyPlanRules {

	public static final int MIN_DAYS = 1;

	public static final int MAX_DAYS = 30;

	public static final int QUESTIONS_PER_DAY = 6;

	public static final int WEAK_WEIGHT = 2;

	public static final int MAX_FOCUS_TOPICS = 20;

	/** The longest list a caller may bring: as many questions as the longest plan holds. */
	public static final int MAX_CHOSEN = MAX_DAYS * QUESTIONS_PER_DAY;

	/** A question the plan may use: slug, topic and level (junior | mid | senior | null), in learning order. */
	public record Candidate(String slug, String topic, String level) {
	}

	private StudyPlanRules() {
	}

	/** Topic order of the plan: weak topics (weakest first) among {@code topics}, then the rest in their order. */
	public static List<String> topicOrder(List<String> topics, List<String> weakTopics) {
		Set<String> ordered = new LinkedHashSet<>();
		weakTopics.stream().filter(topics::contains).forEach(ordered::add);
		ordered.addAll(topics);
		return List.copyOf(ordered);
	}

	/**
	 * The plan's items, positions from 0 on each day (the notebook page first). {@code pool} is in learning order;
	 * {@code notebookPages} maps a topic to its notebook page ({@code notebook/page}).
	 */
	public static List<Item> layOut(int days, TargetLevel level, List<String> topics, List<String> weakTopics,
			List<Candidate> pool, Map<String, String> notebookPages) {
		requireDays(days);
		List<String> order = topicOrder(topics, weakTopics);
		Set<String> weak = new HashSet<>(weakTopics);
		Map<String, Deque<Candidate>> queues = new LinkedHashMap<>();
		order.forEach(topic -> queues.put(topic, new ArrayDeque<>()));
		Set<String> seen = new HashSet<>();
		for (Candidate candidate : pool) {
			Deque<Candidate> queue = queues.get(candidate.topic());
			if (queue != null && level.includes(candidate.level()) && seen.add(candidate.slug())) {
				queue.add(candidate);
			}
		}

		Map<String, List<Candidate>> picked = new LinkedHashMap<>();
		order.forEach(topic -> picked.put(topic, new ArrayList<>()));
		int budget = days * QUESTIONS_PER_DAY;
		boolean progress = true;
		while (budget > 0 && progress) {
			progress = false;
			for (String topic : order) {
				Deque<Candidate> queue = queues.get(topic);
				int take = weak.contains(topic) ? WEAK_WEIGHT : 1;
				for (int i = 0; i < take && budget > 0 && !queue.isEmpty(); i++) {
					picked.get(topic).add(queue.poll());
					budget--;
					progress = true;
				}
			}
		}
		return spread(days, picked.values().stream().flatMap(List::stream).toList(), notebookPages);
	}

	/** The caller's own questions in the caller's order, split into days like any other plan (repeats dropped). */
	public static List<Item> layOutChosen(int days, List<Candidate> chosen) {
		requireDays(days);
		Map<String, Candidate> distinct = new LinkedHashMap<>();
		chosen.forEach(candidate -> distinct.putIfAbsent(candidate.slug(), candidate));
		return spread(days, distinct.values().stream().limit(MAX_CHOSEN).toList(), Map.of());
	}

	private static void requireDays(int days) {
		if (days < MIN_DAYS || days > MAX_DAYS) {
			throw new IllegalArgumentException("days must be " + MIN_DAYS + "-" + MAX_DAYS);
		}
	}

	private static List<Item> spread(int days, List<Candidate> sequence, Map<String, String> notebookPages) {
		List<Item> items = new ArrayList<>();
		Set<String> usedPages = new HashSet<>();
		int total = sequence.size();
		int perDay = Math.ceilDiv(total, days);
		for (int day = 1; day <= days; day++) {
			List<Candidate> today = sequence.subList(Math.min((day - 1) * perDay, total), Math.min(day * perDay, total));
			int position = 0;
			String pageTopic = today.stream()
				.map(Candidate::topic)
				.distinct()
				.filter(t -> notebookPages.containsKey(t) && !usedPages.contains(notebookPages.get(t)))
				.findFirst()
				.orElse(null);
			if (pageTopic != null) {
				String page = notebookPages.get(pageTopic);
				usedPages.add(page);
				items.add(new Item(0, day, position++, Kind.NOTEBOOK, pageTopic, page, null));
			}
			for (Candidate question : today) {
				items.add(new Item(0, day, position++, Kind.QUESTION, question.topic(), question.slug(), null));
			}
		}
		return items;
	}

}
