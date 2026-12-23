package com.vinhnq.api.course.application;

import com.vinhnq.api.audit.application.AuditService;
import com.vinhnq.api.course.domain.Chapter;
import com.vinhnq.api.course.domain.ChapterUpload;
import com.vinhnq.api.course.domain.CourseFile;
import com.vinhnq.api.course.persistence.CourseRepository;
import com.vinhnq.api.rbac.domain.Actor;
import com.vinhnq.api.rbac.domain.Permission;
import com.vinhnq.api.rbac.domain.RbacPolicy;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Uploading a course (apps/web/scripts/upload-course.mjs). The repo is public, so the text and the zips only ever live
 * in the database. The audit log keeps numbers and sizes, never the text.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CourseImport {

	/** One zip; the biggest today is about 100 KB. */
	public static final int FILE_MAX_BYTES = 5 * 1024 * 1024;

	private static final Pattern FILE_NAME = Pattern.compile("[a-z0-9][a-z0-9._-]{0,110}\\.zip");

	private final CourseRepository courses;

	private final AuditService audit;

	@Transactional(readOnly = true)
	public List<Chapter.Info> chapters(Actor actor, String course) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		requireCourse(course);
		return courses.chapters(course);
	}

	@Transactional
	public void saveChapter(Actor actor, String course, ChapterUpload chapter) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		requireCourse(course);
		courses.saveChapter(course, chapter, actor.userId());
		audit.record(actor.userId(), "course.chapter.save", "course:" + course + "/" + chapter.number(),
				Map.of("chars", chapter.body().length(), "diagrams", chapter.diagrams().size(), "free", chapter.free(),
						"published", chapter.published()));
	}

	@Transactional
	public CourseFile saveFile(Actor actor, String course, int chapter, CourseFile.Kind kind, String name,
			byte[] content) {
		RbacPolicy.require(actor, Permission.CONTENT_MANAGE);
		requireCourse(course);
		if (name == null || !FILE_NAME.matcher(name).matches()) {
			throw new InvalidInputException("name must be a lower-case .zip file name");
		}
		if (content == null || content.length > FILE_MAX_BYTES || !isZip(content)) {
			throw new InvalidInputException("The body must be a zip of at most " + FILE_MAX_BYTES + " bytes");
		}
		if (courses.chapters(course).stream().noneMatch(c -> c.number() == chapter)) {
			throw new NotFoundException("No chapter " + chapter + ": upload its text first");
		}
		CourseFile file = new CourseFile(chapter, kind, name, content.length, sha256(content));
		courses.saveFile(course, file, content, actor.userId());
		audit.record(actor.userId(), "course.file.save", "course:" + course + "/" + chapter,
				Map.of("kind", kind.key(), "name", name, "size", file.size(), "sha256", file.sha256()));
		return file;
	}

	private void requireCourse(String course) {
		if (course == null || courses.course(course).isEmpty()) {
			throw new NotFoundException("No course " + course);
		}
	}

	/** Local file header: "PK\3\4". */
	private static boolean isZip(byte[] b) {
		return b.length > 4 && b[0] == 'P' && b[1] == 'K' && b[2] == 3 && b[3] == 4;
	}

	private static String sha256(byte[] content) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
