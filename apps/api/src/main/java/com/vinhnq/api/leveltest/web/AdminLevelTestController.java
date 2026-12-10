package com.vinhnq.api.leveltest.web;

import com.vinhnq.api.leveltest.application.LevelTestBoard;
import com.vinhnq.api.leveltest.domain.LevelTest;
import com.vinhnq.api.leveltest.domain.LevelTestRules;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.security.SessionUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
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

/** Admin: level test attempts with their cheating flags and signals, the weekly board, prizes and revoking one. */
@RestController
@Tag(name = "Admin: level test", description = "Attempts with flags, weekly board, prizes")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminLevelTestController {

	private static final int PAGE = 50;

	private final LevelTestBoard board;

	private final Clock clock;

	record AttemptsPage(List<LevelTest.AdminRow> items, Long next) {
	}

	record BoardResponse(LocalDate weekStart, LocalDate weekEnd, List<LevelTest.BoardRow> rows) {
	}

	record RevokeRequest(String reason) {
	}

	@Operation(summary = "Attempts newest first (keyset `before` = last id), optionally only flagged ones")
	@GetMapping("/api/admin/level-test/attempts")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<AttemptsPage> attempts(@RequestParam(defaultValue = "false") boolean flagged,
			@RequestParam(required = false) Long before) {
		List<LevelTest.AdminRow> rows = board.adminPage(flagged, before, PAGE + 1);
		Long next = rows.size() > PAGE ? rows.get(PAGE - 1).id() : null;
		return noStore(new AttemptsPage(rows.size() > PAGE ? rows.subList(0, PAGE) : rows, next));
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

	private static <T> ResponseEntity<T> noStore(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

}
