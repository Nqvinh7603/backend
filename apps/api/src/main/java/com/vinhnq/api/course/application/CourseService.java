package com.vinhnq.api.course.application;

import com.vinhnq.api.course.domain.Chapter;
import com.vinhnq.api.course.domain.ChapterPreview;
import com.vinhnq.api.course.domain.Course;
import com.vinhnq.api.course.domain.CourseAccess;
import com.vinhnq.api.course.domain.CourseFile;
import com.vinhnq.api.course.domain.Learners.Via;
import com.vinhnq.api.course.persistence.CourseRepository;
import com.vinhnq.api.course.persistence.EnrollmentRepository;
import com.vinhnq.api.pro.application.EntitlementService;
import com.vinhnq.api.pro.application.PaymentService;
import com.vinhnq.api.pro.domain.PaidMax;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.pro.domain.ProException;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.user.application.UserService;
import java.time.Clock;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reading a course. Access is decided here on every call ({@link CourseAccess}); {@code userId} null = a guest. A
 * chapter that is not published does not exist (404) except for staff who manage content. Whether the course is visible
 * at all (the {@code course} flag) is checked before, in the controller.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CourseService {

	/** Fewer learners than this and the public page says nothing. */
	static final int SHOWN_FROM = 20;

	private final CourseRepository courses;

	private final EnrollmentRepository enrollments;

	private final EntitlementService entitlements;

	private final PaymentService payments;

	private final UserService users;

	private final Clock clock;

	/**
	 * What anyone may see of a course, plus what this viewer has. {@code plan} null = not sold now. {@code learners} null
	 * = fewer than {@link #SHOWN_FROM} joined.
	 */
	public record Outline(Course course, Plan plan, List<Chapter.Info> chapters, CourseAccess access,
			List<Integer> done, boolean joined, Integer learners) {
	}

	public record Opened(Chapter chapter, boolean done) {
	}

	public record Download(CourseFile file, byte[] content) {
	}

	@Transactional(readOnly = true)
	public Outline outline(String slug, Long userId) {
		Course course = require(slug);
		CourseAccess access = access(course, userId);
		List<Chapter.Info> chapters = courses.chapters(slug).stream().filter(c -> c.published() || access.staff()).toList();
		boolean onSale = !course.free() && chapters.stream().anyMatch(Chapter.Info::published);
		Plan plan = onSale ? payments.plan(course.planCode()).filter(Plan::active).orElse(null) : null;
		int count = enrollments.count(slug);
		return new Outline(course, plan, chapters, access,
				userId == null ? List.of() : courses.done(userId, slug), userId != null && enrollments.joined(userId, slug),
				count < SHOWN_FROM ? null : count);
	}

	/** Opening a chapter is also how a paid course learns who is on it; a free one is joined by its button only. */
	@Transactional
	public Opened chapter(String slug, int number, Long userId) {
		Chapter chapter = readable(slug, number, userId);
		if (userId != null) {
			Course course = require(slug);
			Via via = via(course, access(course, userId));
			if (!course.free() && via != Via.STAFF) {
				enrollments.join(userId, slug, via);
			}
			enrollments.read(userId, slug, number);
		}
		return new Opened(chapter, userId != null && courses.done(userId, slug).contains(number));
	}

	/** The free sample of a published chapter, for whoever has not opened the course yet. */
	@Transactional(readOnly = true)
	public ChapterPreview preview(String slug, int number) {
		require(slug);
		return courses.chapter(slug, number)
			.filter(c -> c.info().published())
			.map(ChapterPreview::of)
			.orElseThrow(() -> new NotFoundException("No chapter " + number));
	}

	@Transactional(readOnly = true)
	public Download file(String slug, int number, CourseFile.Kind kind, Long userId) {
		Chapter chapter = readable(slug, number, userId);
		CourseFile file = chapter.info()
			.files()
			.stream()
			.filter(f -> f.kind() == kind)
			.findFirst()
			.orElseThrow(() -> new NotFoundException("No such file"));
		return new Download(file, courses.content(slug, number, kind).orElseThrow());
	}

	/** Joins a course: a free one opens at once, a paid one only counts the member as a learner. Twice changes nothing. */
	@Transactional
	public void join(String slug, long userId) {
		Course course = require(slug);
		enrollments.join(userId, slug, via(course, access(course, userId)));
	}

	private static Via via(Course course, CourseAccess access) {
		if (access.staff()) {
			return Via.STAFF;
		}
		if (course.free()) {
			return Via.FREE;
		}
		return access.owned() ? Via.BOUGHT : access.maxUntil() != null ? Via.MAX : Via.TRIAL;
	}

	@Transactional
	public void setDone(String slug, int number, long userId, boolean done) {
		readable(slug, number, userId);
		courses.setDone(userId, slug, number, done);
	}

	private Chapter readable(String slug, int number, Long userId) {
		Course course = require(slug);
		CourseAccess access = access(course, userId);
		Chapter chapter = courses.chapter(slug, number)
			.filter(c -> c.info().published() || access.staff())
			.orElseThrow(() -> new NotFoundException("No chapter " + number));
		if (!access.canRead(chapter.info())) {
			throw course.free() ? new ProException(403, userId == null ? "sign_in_required" : "join_required",
					"Join this free course to read the chapter") : new ProException(403, "course_required", "This chapter is part of the paid course");
		}
		return chapter;
	}

	private CourseAccess access(Course course, Long userId) {
		if (userId == null) {
			return CourseAccess.NONE;
		}
		boolean staff = users.actorById(userId).has(Permission.CONTENT_MANAGE);
		if (course.free()) {
			return CourseAccess.ofMember(staff, enrollments.joined(userId, course.slug()));
		}
		List<PaidMax> max = entitlements.paidMax(userId);
		return CourseAccess.of(courses.owns(userId, course.slug()), staff, max, course.includedPlans(), clock.instant());
	}

	private Course require(String slug) {
		return courses.course(slug).orElseThrow(() -> new NotFoundException("No course " + slug));
	}

}
