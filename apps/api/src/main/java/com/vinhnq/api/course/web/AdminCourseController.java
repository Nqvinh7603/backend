package com.vinhnq.api.course.web;

import com.vinhnq.api.course.application.CourseImport;
import com.vinhnq.api.course.domain.Chapter;
import com.vinhnq.api.course.domain.ChapterUpload;
import com.vinhnq.api.course.domain.CourseFile;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import com.vinhnq.api.user.application.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Course upload, used by apps/web/scripts/upload-course.mjs. Fixed paths (the chapter is in the body or the query):
 * {@code app.limits.large-body-paths} matches whole paths, and {@link CourseUploadSizeLimitFilter} caps both.
 */
@RestController
@Tag(name = "Admin: courses", description = "Upload course chapters and zips")
@RequestMapping("/api/admin/courses")
@PreAuthorize("hasAuthority('PERM_content.manage')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminCourseController {

	static final String CHAPTERS = "/api/admin/courses/chapters";

	static final String FILES = "/api/admin/courses/files";

	private final CourseImport imports;

	private final CurrentUser currentUser;

	record FileRow(String kind, String name, int size, String sha256) {

		static FileRow of(CourseFile f) {
			return new FileRow(f.kind().key(), f.name(), f.size(), f.sha256());
		}

	}

	record ChapterRow(int number, String title, boolean free, boolean published, List<FileRow> files) {
	}

	record ChapterRequest(String course, int number, String title, String summary, String duration, boolean free,
			boolean published, String body, Map<String, String> diagrams) {

		/** Never the text (a record's default toString would print it). */
		@Override
		public String toString() {
			return "ChapterRequest[" + course + "/" + number + "]";
		}

	}

	@Operation(summary = "Every chapter, drafts too, with its zips and their sha256 (no text)")
	@GetMapping("/chapters")
	ResponseEntity<List<ChapterRow>> list(@AuthenticationPrincipal SessionUser principal, @RequestParam String course) {
		return noStore(imports.chapters(currentUser.actor(principal), course).stream().map(AdminCourseController::row).toList());
	}

	@Operation(summary = "Creates or replaces one chapter's text; its zips stay")
	@PutMapping("/chapters")
	ResponseEntity<Void> chapter(@AuthenticationPrincipal SessionUser principal, @RequestBody ChapterRequest body) {
		imports.saveChapter(currentUser.actor(principal), body.course(),
				new ChapterUpload(body.number(), body.title(), body.summary(), body.duration(), body.free(),
						body.published(), body.body(), body.diagrams()));
		return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
	}

	@Operation(summary = "Creates or replaces one zip of a chapter (the request body is the zip)")
	@PutMapping(path = "/files", consumes = "application/zip")
	ResponseEntity<FileRow> file(@AuthenticationPrincipal SessionUser principal, @RequestParam String course,
			@RequestParam int chapter, @RequestParam String kind, @RequestParam String name, @RequestBody byte[] zip) {
		return noStore(FileRow.of(imports.saveFile(currentUser.actor(principal), course, chapter,
				CourseFile.Kind.of(kind).orElseThrow(() -> new InvalidInputException("kind must be starter or solution")),
				name, zip)));
	}

	private static ChapterRow row(Chapter.Info c) {
		return new ChapterRow(c.number(), c.title(), c.free(), c.published(),
				c.files().stream().map(FileRow::of).toList());
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
