package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.AdminActivityService;
import com.vinhnq.api.admin.domain.ActivityDay;
import com.vinhnq.api.shared.domain.PageResult;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Tag(name = "Admin: activity", description = "What members did on one Vietnam day")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminActivityController {

	private final AdminActivityService activity;

	/**
	 * One Vietnam day ({@code day=YYYY-MM-DD}, default today): {@code kpis}, then one row per active member, most
	 * activity first, in numbered pages ({@code page} 0-based, {@code size} 1..1000, {@code total} every active
	 * member). Same permission as People. Never cached: the day is still running.
	 */
	@GetMapping("/api/admin/activity")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<ActivityDay.Page> day(@RequestParam(required = false) String day,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "" + PageResult.DEFAULT_SIZE) @Min(1) @Max(PageResult.MAX_SIZE) int size) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(activity.day(parseDay(day), page, size));
	}

	private LocalDate parseDay(String day) {
		if (day == null || day.isBlank()) {
			return activity.today();
		}
		try {
			return LocalDate.parse(day.strip());
		}
		catch (DateTimeParseException bad) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid day, expected YYYY-MM-DD");
		}
	}

}
