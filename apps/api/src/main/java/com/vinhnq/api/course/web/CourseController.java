package com.vinhnq.api.course.web;

import com.vinhnq.api.access.application.FeatureFlags;
import com.vinhnq.api.access.domain.Flag;
import com.vinhnq.api.course.application.CourseService;
import com.vinhnq.api.course.domain.Chapter;
import com.vinhnq.api.course.domain.ChapterPreview;
import com.vinhnq.api.course.domain.CourseAccess;
import com.vinhnq.api.course.domain.CourseFile;
import com.vinhnq.api.pro.domain.Plan;
import com.vinhnq.api.shared.domain.NotFoundException;
import com.vinhnq.api.shared.ratelimit.RateLimiter;
import com.vinhnq.api.shared.ratelimit.RateLimiter.Limit;
import com.vinhnq.api.shared.security.ClientIp;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Courses, behind the {@code course} flag: whoever is outside its audience gets 404 everywhere here. The outline never
 * carries chapter text; chapters and zips are checked per request ({@link CourseAccess}). Nothing here may be stored by
 * a browser cache or a CDN. Buying goes through {@code POST /api/pro/orders} with the course's plan.
 */
@RestController
@Tag(name = "Courses", description = "Course outline, chapters, zips and progress")
@RequestMapping("/api/courses/{slug}")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CourseController {

	/** Per member, or per address for a guest taking the free chapter's zips. */
	private static final Limit DOWNLOADS = new Limit("course-file", 60, Duration.ofHours(1));

	private final CourseService courses;

	private final FeatureFlags flags;

	private final RateLimiter limiter;

	record FileBody(String kind, String name, int size) {

		static List<FileBody> of(List<CourseFile> files) {
			return files.stream().map(f -> new FileBody(f.kind().key(), f.name(), f.size())).toList();
		}

	}

	record ChapterItem(int number, String title, String summary, String duration, boolean free, boolean published,
			boolean readable, boolean done, List<String> lessons, List<FileBody> files) {
	}

	/** {@code maxUntil} / {@code maxFrom}: open through a paid Max period until / from then. */
	record AccessBody(boolean full, boolean owned, Instant maxUntil, Instant maxFrom, boolean staff) {
	}

	/**
	 * {@code priceVnd} null: not sold now. {@code free}: never sold, open to any member who joined. {@code learners}
	 * null: too few to show.
	 */
	record OutlineBody(String slug, String title, boolean free, String plan, Integer priceVnd, int listPriceVnd, int plannedChapters,
			List<ChapterItem> chapters, AccessBody access, boolean joined, Integer learners) {
	}

	record ChapterBody(int number, String title, String summary, String duration, boolean free, boolean published,
			String body, Map<String, String> diagrams, List<FileBody> files, boolean done) {
	}

	/** {@code opening}: up to the second heading; {@code question}: the first interview question. Either may be empty. */
	record PreviewBody(String opening, String question, Map<String, String> diagrams) {
	}

	record DoneRequest(boolean done) {
	}

	record JoinedBody(boolean joined) {
	}

	@Operation(summary = "Chapter list, price and what the viewer has; never any chapter text")
	@GetMapping
	ResponseEntity<OutlineBody> outline(@PathVariable String slug, Authentication authentication) {
		CourseService.Outline o = courses.outline(slug, viewer(authentication));
		CourseAccess access = o.access();
		Plan plan = o.plan();
		return noStore(new OutlineBody(o.course().slug(), o.course().title(), o.course().free(), o.course().planCode(),
				plan == null ? null : plan.priceVnd(), o.course().listPriceVnd(), o.course().plannedChapters(),
				o.chapters()
					.stream()
					.map(c -> new ChapterItem(c.number(), c.title(), c.summary(), c.duration(), c.free(), c.published(),
							access.canRead(c), o.done().contains(c.number()), c.lessons(), FileBody.of(c.files())))
					.toList(),
				new AccessBody(access.full(), access.owned(), access.maxUntil(), access.maxFrom(), access.staff()),
				o.joined(), o.learners()));
	}

	@Operation(summary = "One chapter's text; 403 course_required when the viewer has not bought the course")
	@GetMapping("/chapters/{number}")
	ResponseEntity<ChapterBody> chapter(@PathVariable String slug, @PathVariable int number,
			Authentication authentication) {
		CourseService.Opened opened = courses.chapter(slug, number, viewer(authentication));
		Chapter.Info c = opened.chapter().info();
		return noStore(new ChapterBody(c.number(), c.title(), c.summary(), c.duration(), c.free(), c.published(),
				opened.chapter().body(), opened.chapter().diagrams(), FileBody.of(c.files()), opened.done()));
	}

	@Operation(summary = "The free sample of a chapter: its opening and one interview question")
	@GetMapping("/chapters/{number}/preview")
	ResponseEntity<PreviewBody> preview(@PathVariable String slug, @PathVariable int number,
			Authentication authentication) {
		viewer(authentication);
		ChapterPreview p = courses.preview(slug, number);
		return noStore(new PreviewBody(p.opening(), p.question(), p.diagrams()));
	}

	@Operation(summary = "A chapter's zip: kind starter or solution")
	@GetMapping("/chapters/{number}/files/{kind}")
	ResponseEntity<byte[]> file(@PathVariable String slug, @PathVariable int number, @PathVariable String kind,
			Authentication authentication, HttpServletRequest request) {
		Long viewer = viewer(authentication);
		limiter.require(DOWNLOADS, viewer == null ? "ip:" + ClientIp.of(request) : "user:" + viewer, true);
		CourseService.Download d = courses.file(slug, number,
				CourseFile.Kind.of(kind).orElseThrow(() -> new NotFoundException("No such file")), viewer);
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore().cachePrivate())
			.contentType(MediaType.parseMediaType("application/zip"))
			.header(HttpHeaders.CONTENT_DISPOSITION,
					ContentDisposition.attachment().filename(d.file().name()).build().toString())
			.header("X-Content-Type-Options", "nosniff")
			.body(d.content());
	}

	@Operation(summary = "Joins the course; a free one opens every chapter")
	@PostMapping("/join")
	ResponseEntity<JoinedBody> join(@PathVariable String slug, Authentication authentication) {
		courses.join(slug, viewer(authentication));
		return noStore(new JoinedBody(true));
	}

	@Operation(summary = "Marks a chapter the member can read as done, or not done")
	@PutMapping("/chapters/{number}/done")
	ResponseEntity<DoneRequest> done(@PathVariable String slug, @PathVariable int number,
			@RequestBody DoneRequest body, Authentication authentication) {
		Long viewer = viewer(authentication);
		courses.setDone(slug, number, viewer, body.done());
		return noStore(body);
	}

	/** The signed-in member's id, null for a guest; 404 while the course is hidden from them. */
	private Long viewer(Authentication authentication) {
		if (!flags.isEnabled(Flag.COURSE, authentication)) {
			throw new NotFoundException("Not found");
		}
		return authentication != null && authentication.getPrincipal() instanceof SessionUser user ? user.id() : null;
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore().cachePrivate()).body(body);
	}

}
