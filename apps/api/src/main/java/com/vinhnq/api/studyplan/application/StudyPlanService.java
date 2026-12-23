package com.vinhnq.api.studyplan.application;

import com.vinhnq.api.content.application.ContentStatusService;
import com.vinhnq.api.content.domain.StudyQuestion;
import com.vinhnq.api.leveltest.application.LevelTestService;
import com.vinhnq.api.leveltest.application.WeakSpots;
import com.vinhnq.api.pro.application.NotebookService;
import com.vinhnq.api.pro.application.ProAccess;
import com.vinhnq.api.pro.domain.ProStatus;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.studyplan.domain.PlanView;
import com.vinhnq.api.studyplan.domain.StudyPlan;
import com.vinhnq.api.studyplan.domain.StudyPlan.Item;
import com.vinhnq.api.studyplan.domain.StudyPlan.Kind;
import com.vinhnq.api.studyplan.domain.StudyPlanRules;
import com.vinhnq.api.studyplan.domain.StudyPlanRules.Candidate;
import com.vinhnq.api.studyplan.domain.TargetLevel;
import com.vinhnq.api.studyplan.persistence.StudyPlanRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Lộ trình ôn cấp tốc": a day-by-day plan of existing questions (and notebook pages) up to the interview date, weak
 * level-test topics first ({@link StudyPlanRules}). Free for every member; Pro questions show locked for members
 * without Pro, notebook pages locked unless owned. Hidden or scheduled questions never show, also when they are hidden
 * after the plan was made.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class StudyPlanService {

	public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

	private final StudyPlanRepository plans;

	private final ContentStatusService content;

	private final LevelTestService levelTests;

	private final ProAccess pro;

	private final NotebookService notebooks;

	private final Clock clock;

	/**
	 * What the member asked for. {@code level} null: the latest level test's, else Middle. {@code focusTopics} empty:
	 * every level-test topic. {@code notebookPages}: topic to {@code notebook/page} (the web app owns the notebooks).
	 * {@code questions} not empty: exactly these questions in this order (the web app read them from a job ad), instead
	 * of a choice by topic; slugs that are unknown, hidden or not published yet are left out.
	 */
	public record Request(LocalDate interviewDate, TargetLevel level, List<String> focusTopics,
			Map<String, String> notebookPages, List<String> questions) {

		public Request {
			focusTopics = List.copyOf(focusTopics);
			notebookPages = Map.copyOf(notebookPages);
			questions = List.copyOf(questions);
		}

	}

	@Transactional(readOnly = true)
	public Optional<PlanView> mine(long userId) {
		Instant now = clock.instant();
		return plans.findByUser(userId).map(plan -> view(plan, content.studyQuestions(now), now));
	}

	/** (Re)builds the member's plan from today; ticks of items that stay in the plan are kept. */
	@Transactional
	public PlanView generate(long userId, Request request) {
		Instant now = clock.instant();
		LocalDate today = LocalDate.ofInstant(now, ZONE);
		long days = request.interviewDate().toEpochDay() - today.toEpochDay();
		if (days < StudyPlanRules.MIN_DAYS || days > StudyPlanRules.MAX_DAYS) {
			throw new InvalidInputException("The interview must be " + StudyPlanRules.MIN_DAYS + "-"
					+ StudyPlanRules.MAX_DAYS + " days from today");
		}
		Optional<WeakSpots> spots = levelTests.weakSpots(userId);
		TargetLevel level = request.level() != null ? request.level()
				: spots.map(WeakSpots::level).flatMap(TargetLevel::fromKey).orElse(TargetLevel.MIDDLE);
		List<String> topics = request.focusTopics().isEmpty() ? LevelTestService.coveredTopics()
				: request.focusTopics();
		List<String> weak = spots.map(WeakSpots::weakTopics)
			.orElse(List.of())
			.stream()
			.filter(topics::contains)
			.toList();
		List<StudyQuestion> pool = content.studyQuestions(now);
		List<Candidate> candidates = pool.stream().map(q -> new Candidate(q.slug(), q.topic(), q.level())).toList();
		List<Item> laid = request.questions().isEmpty()
				? StudyPlanRules.layOut((int) days, level, topics, weak, candidates, request.notebookPages())
				: StudyPlanRules.layOutChosen((int) days, chosen(request.questions(), candidates));

		Map<String, Instant> done = new HashMap<>();
		plans.findByUser(userId)
			.ifPresent(old -> old.items()
				.stream()
				.filter(i -> i.doneAt() != null)
				.forEach(i -> done.putIfAbsent(i.key(), i.doneAt())));
		List<Item> items = laid.stream()
			.map(i -> new Item(0, i.day(), i.position(), i.kind(), i.topic(), i.ref(), done.get(i.key())))
			.toList();
		StudyPlan stored = plans.replace(new StudyPlan(0, userId, request.interviewDate(), today, level,
				request.focusTopics(), weak, now, items), now);
		return view(stored, pool, now);
	}

	private static List<Candidate> chosen(List<String> slugs, List<Candidate> pool) {
		Map<String, Candidate> bySlug = pool.stream()
			.collect(Collectors.toMap(Candidate::slug, Function.identity(), (a, b) -> a));
		List<Candidate> known = slugs.stream().map(bySlug::get).filter(Objects::nonNull).toList();
		if (known.isEmpty()) {
			throw new InvalidInputException("None of these questions can be studied");
		}
		return known;
	}

	@Transactional
	public void tick(long userId, long itemId, boolean done) {
		if (!plans.markDone(userId, itemId, done ? clock.instant() : null)) {
			throw new NotFoundException("No plan item " + itemId);
		}
	}

	@Transactional
	public void delete(long userId) {
		plans.delete(userId);
	}

	private PlanView view(StudyPlan plan, List<StudyQuestion> pool, Instant now) {
		LocalDate today = LocalDate.ofInstant(now, ZONE);
		ProStatus status = pro.status(plan.userId());
		boolean isPro = status.isPro();
		Map<String, StudyQuestion> visible = pool.stream()
			.collect(Collectors.toMap(StudyQuestion::slug, Function.identity(), (a, b) -> a));
		NotebookService.Owned owned = notebooks.owned(plan.userId());
		boolean showPages = !owned.notebooks().isEmpty() || notebooks.visibleTo(plan.userId());

		Map<Integer, List<PlanView.Entry>> byDay = new HashMap<>();
		int total = 0;
		int done = 0;
		for (Item item : plan.items()) {
			PlanView.Entry entry = item.kind() == Kind.QUESTION ? question(item, visible.get(item.ref()), isPro, status.maxQuestions())
					: showPages ? page(item, owned) : null;
			if (entry == null) {
				continue;
			}
			byDay.computeIfAbsent(item.day(), d -> new ArrayList<>()).add(entry);
			total++;
			done += entry.done() ? 1 : 0;
		}
		List<PlanView.Day> days = new ArrayList<>();
		for (int day = 1; day <= plan.days(); day++) {
			days.add(new PlanView.Day(day, plan.startDate().plusDays(day - 1L), byDay.getOrDefault(day, List.of())));
		}
		return new PlanView(plan.interviewDate(), plan.startDate(), plan.days(), plan.dayOf(today), plan.level().key(),
				plan.focusTopics(), plan.weakTopics(), isPro, total, done, days);
	}

	/** Null when the question is no longer shown (hidden, scheduled or gone from the catalog). */
	private static PlanView.Entry question(Item item, StudyQuestion question, boolean isPro, boolean maxQuestions) {
		if (question == null) {
			return null;
		}
		return new PlanView.Entry(item.id(), Kind.QUESTION.key(), question.topic(), question.slug(), null, null,
				question.titleVi(), question.titleEn(), question.level(), question.access().key(),
				!question.access().readableBy(isPro, maxQuestions), item.doneAt() != null);
	}

	private static PlanView.Entry page(Item item, NotebookService.Owned owned) {
		String[] parts = item.ref().split("/", 2);
		String notebook = parts[0];
		String page = parts.length > 1 ? parts[1] : "";
		boolean has = owned.all() || owned.notebooks().contains(notebook);
		return new PlanView.Entry(item.id(), Kind.NOTEBOOK.key(), item.topic(), null, notebook, page, null, null, null,
				null, !has, item.doneAt() != null);
	}

}
