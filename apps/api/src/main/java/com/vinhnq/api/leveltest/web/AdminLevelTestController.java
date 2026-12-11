package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.leveltest.application.LevelTestAdminService;
import com.vinhnq.api.leveltest.application.LevelTestBoard;
import com.vinhnq.api.leveltest.domain.LevelTest;
import com.vinhnq.api.leveltest.domain.LevelTestAdmin;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin: level test summary, results per topic, attempts (filters, flags, signals) and one attempt in full (audited), the
 * weekly board, prizes and revoking one.
 */
@RestController
@Tag(name = "Admin: level test", description = "Attempts with flags, weekly board, prizes")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminLevelTestController {

	private final LevelTestBoard board;

	private final LevelTestAdminService admin;

	private final Clock clock;

	record BoardResponse(LocalDate weekStart, LocalDate weekEnd, List<LevelTest.BoardRow> rows) {
	}

	record RevokeRequest(String reason) {
	}

	@Operation(summary = "Summary of attempts started between `from` and `to` (Vietnam days, inclusive; blank = open)")
	@GetMapping("/api/admin/level-test/summary")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<LevelTestAdmin.Summary> summary(@RequestParam(required = false) String from,
			@RequestParam(required = false) String to) {
		return noStore(admin.summary(day(from, "from"), day(to, "to")));
	}

	@Operation(summary = "Round-1 answers per interview topic (all 14), weakest first, for attempts started in the range")
	@GetMapping("/api/admin/level-test/topics")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<List<LevelTestAdmin.TopicStat>> topics(@RequestParam(required = false) String from,
			@RequestParam(required = false) String to) {
		return noStore(admin.topics(day(from, "from"), day(to, "to")));
	}

	/**
	 * Attempts newest first with a filtered {@code total}. Follow {@code next} ({@code cursor}, keyset by id) or jump
	 * with {@code page} (0-based) and {@code size}. Filters: {@code level} (junior, middle, senior), {@code verified}
	 * (yes, no: finished attempts only), {@code flagged} (true, false), {@code tier} (free, pro), {@code status} (mcq,
	 * coding, done), {@code from} / {@code to} (start day, Vietnam), {@code q} (email or name contains).
	 */
	@Operation(summary = "Attempts newest first, filtered, keyset `cursor` or `page`/`size`, with the filtered total")
	@GetMapping("/api/admin/level-test/attempts")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<LevelTestAdmin.Page> attempts(@RequestParam(required = false) String level,
			@RequestParam(required = false) String verified, @RequestParam(required = false) String flagged,
			@RequestParam(required = false) String tier, @RequestParam(required = false) String status,
			@RequestParam(required = false) String from, @RequestParam(required = false) String to,
			@RequestParam(required = false) String q, @RequestParam(required = false) String cursor,
			@RequestParam(required = false) Long before, @RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "50") @Min(1) @Max(1000) int size) {
		LevelTestAdmin.Filter filter = new LevelTestAdmin.Filter(
				LevelTestAdminService.range(day(from, "from"), day(to, "to")), oneOf(level, "level", LEVELS),
				yesNo(verified, "verified"), yesNo(flagged, "flagged"), oneOf(tier, "tier", TIERS),
				oneOf(status, "status", STATUSES), q);
		Long after = cursor == null || cursor.isBlank() ? before : parseCursor(cursor);
		return noStore(admin.page(filter, after, Math.multiplyExact(page, size), size));
	}

	@Operation(summary = "One attempt in full: answers vs right options, time per question, code, signals; audited")
	@GetMapping("/api/admin/level-test/attempts/{id}")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<LevelTestAdmin.Detail> attempt(@AuthenticationPrincipal SessionUser principal, @PathVariable long id) {
		return noStore(admin.detail(principal.id(), id));
	}

	@Operation(summary = "The weekly board of the week starting `week` (a Monday, Vietnam), staff excluded")
	@GetMapping("/api/admin/level-test/board")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<BoardResponse> board(@RequestParam(required = false) String week) {
		LocalDate start;
		try {
			start = week == null ? LevelTestRules.weekStart(clock.instant()) : LocalDate.parse(week);
		}
		catch (DateTimeParseException ex) {
			throw new InvalidInputException("week is YYYY-MM-DD");
		}
		start = LevelTestRules.weekStart(start.atStartOfDay(LevelTestRules.ZONE).toInstant());
		return noStore(new BoardResponse(start, start.plusDays(6), board.board(start, LevelTestBoard.TOP)));
	}

	@GetMapping("/api/admin/level-test/prizes")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<List<LevelTest.Prize>> prizes() {
		return noStore(board.prizes(60));
	}

	@Operation(summary = "Revoke a prize found to be fraud (its Pro month is revoked too); audited")
	@PostMapping("/api/admin/level-test/prizes/{id}/revoke")
	@PreAuthorize("hasAuthority('PERM_members.approve')")
	ResponseEntity<LevelTest.Prize> revoke(@AuthenticationPrincipal SessionUser principal, @PathVariable long id,
			@RequestBody(required = false) RevokeRequest body) {
		return noStore(board.revoke(id, principal.id(), body == null ? null : body.reason(), clock.instant()));
	}

	private static final Set<String> LEVELS = Set.of("junior", "middle", "senior");

	private static final Set<String> TIERS = Set.of("free", "pro");

	private static final Set<String> STATUSES = Set.of("mcq", "coding", "done");

	private static LocalDate day(String value, String name) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(value.strip());
		}
		catch (DateTimeParseException ex) {
			throw new InvalidInputException(name + " is YYYY-MM-DD");
		}
	}

	private static String oneOf(String value, String name, Set<String> allowed) {
		if (value == null || value.isBlank() || value.equalsIgnoreCase("all")) {
			return null;
		}
		String key = value.strip().toLowerCase(Locale.ROOT);
		if (!allowed.contains(key)) {
			throw new InvalidInputException("Invalid " + name);
		}
		return key;
	}

	/** yes / true, no / false; blank or all = any. */
	private static Boolean yesNo(String value, String name) {
		if (value == null || value.isBlank() || value.equalsIgnoreCase("all")) {
			return null;
		}
		return switch (value.strip().toLowerCase(Locale.ROOT)) {
			case "yes", "true" -> true;
			case "no", "false" -> false;
			default -> throw new InvalidInputException("Invalid " + name);
		};
	}

	private static Long parseCursor(String cursor) {
		try {
			return Long.parseLong(cursor.strip());
		}
		catch (NumberFormatException ex) {
			throw new InvalidInputException("Invalid cursor");
		}
	}

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
