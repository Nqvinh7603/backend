package com.vinhnq.api.bugreport.web;

import com.vinhnq.api.bugreport.application.BugReportService;
import com.vinhnq.api.bugreport.domain.BugReportFilter;
import com.vinhnq.api.bugreport.domain.BugReportItem;
import com.vinhnq.api.bugreport.domain.BugReportKind;
import com.vinhnq.api.bugreport.domain.BugReportLimits;
import com.vinhnq.api.bugreport.domain.BugReportStatus;
import com.vinhnq.api.shared.domain.PageResult;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin › Nội dung › Góp ý & báo lỗi: list (newest first, filters, page / size like People), one report with its
 * context, its screenshot (admins only, never cached), and the triage status + note (audited). Same permission as the
 * contribution queue: reader feedback is reviewed by the same people.
 */
@RestController
@Tag(name = "Admin: bug reports", description = "Feedback and bug reports triage")
@RequestMapping("/api/admin/bug-reports")
@PreAuthorize("hasAuthority('PERM_contributions.review')")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminBugReportController {

	private final BugReportService reports;

	record UpdateRequest(@NotNull BugReportStatus status, @Size(max = BugReportLimits.NOTE_MAX) String note) {
	}

	@Operation(summary = "Reports newest first; filters status, kind, q (message / email / page); page 0-based + size")
	@GetMapping
	ResponseEntity<PageResult<BugReportItem>> list(@RequestParam(required = false) BugReportStatus status,
			@RequestParam(required = false) BugReportKind kind, @RequestParam(required = false) String q,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "50") @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		return noStore(reports.page(new BugReportFilter(status, kind, q), page, size));
	}

	@GetMapping("/{id}")
	ResponseEntity<BugReportItem> detail(@PathVariable long id) {
		return noStore(reports.detail(id));
	}

	@Operation(summary = "The report's screenshot (PNG / JPEG / WebP), 404 when it has none")
	@GetMapping("/{id}/screenshot")
	ResponseEntity<byte[]> screenshot(@PathVariable long id) {
		return reports.screenshot(id)
			.map(shot -> ResponseEntity.ok()
				.cacheControl(CacheControl.noStore())
				.contentType(MediaType.parseMediaType(shot.contentType()))
				.header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"report-" + id + "\"")
				.header("X-Content-Type-Options", "nosniff")
				.body(shot.bytes()))
			.orElseGet(() -> ResponseEntity.notFound().build());
	}

	@PatchMapping("/{id}")
	ResponseEntity<BugReportItem> update(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@Valid @RequestBody UpdateRequest body) {
		return noStore(reports.update(principal.id(), id, body.status(), body.note()));
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
