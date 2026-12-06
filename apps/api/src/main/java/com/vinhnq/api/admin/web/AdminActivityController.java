package com.vinhnq.api.admin.web;

import com.vinhnq.api.admin.application.AdminActivityService;
import com.vinhnq.api.admin.domain.ActivityDay;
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
	 * One Vietnam day ({@code day=YYYY-MM-DD}, default today): {@code kpis} on the first page, then one row per active
	 * member, most activity first. Follow {@code next} as {@code cursor} for the following page. Same permission as
	 * People. Never cached: the day is still running.
	 */
	@GetMapping("/api/admin/activity")
	@PreAuthorize("hasAuthority('PERM_users.read')")
	ResponseEntity<ActivityDay.Page> day(@RequestParam(required = false) String day,
			@RequestParam(required = false) String cursor,
			@RequestParam(defaultValue = "50") @Min(1) @Max(200) int size) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(activity.day(parseDay(day), parseCursor(cursor), size));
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

	private static ActivityDay.Cursor parseCursor(String cursor) {
		if (cursor == null || cursor.isBlank()) {
			return null;
		}
		String[] parts = cursor.strip().split(":");
		try {
			if (parts.length == 2) {
				return new ActivityDay.Cursor(Integer.parseInt(parts[0]), Long.parseLong(parts[1]));
			}
		}
		catch (NumberFormatException bad) {
			// answered below
		}
		throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid cursor");
	}

}
