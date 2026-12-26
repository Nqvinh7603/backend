package com.vinhnq.api.course.web;

import com.vinhnq.api.course.application.CourseLearners;
import com.vinhnq.api.course.domain.Learners;
import com.vinhnq.api.shared.domain.PageResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The admin Courses screen: how many joined and who. Names and emails, so the same permission as the people table. */
@RestController
@Tag(name = "Admin: courses", description = "Upload course chapters and zips; who joined")
@RequestMapping("/api/admin/courses")
@PreAuthorize("hasAuthority('PERM_users.read')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminLearnersController {

	private final CourseLearners learners;

	@Operation(summary = "Per course: joined, new this week, bought, through Max, trials, started, finished")
	@GetMapping("/stats")
	ResponseEntity<List<Learners.Stats>> stats() {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(learners.stats());
	}

	@Operation(summary = "Learners, newest first; filter by course, how they joined, name or email")
	@GetMapping("/learners")
	ResponseEntity<PageResult<Learners.Row>> learners(@RequestParam(required = false) String course,
			@RequestParam(required = false) Learners.Via via, @RequestParam(required = false) @Size(max = 100) String q,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "50") @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(learners.page(course, via, q, page, size));
	}

}
