package com.vinhnq.api.board.web;

import com.vinhnq.api.board.application.BoardService;
import com.vinhnq.api.board.application.BoardService.BoardPatch;
import com.vinhnq.api.board.application.BoardService.LabelPatch;
import com.vinhnq.api.board.application.BoardService.ListPatch;
import com.vinhnq.api.board.domain.BoardImport;
import com.vinhnq.api.board.domain.BoardViews.BoardDetail;
import com.vinhnq.api.board.domain.BoardViews.BoardSummary;
import com.vinhnq.api.board.domain.BoardViews.Label;
import com.vinhnq.api.board.domain.BoardViews.ListView;
import com.vinhnq.api.shared.security.SessionUser;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * "My boards" (/me/boards): a signed-in member's private boards, lists and labels. Session + CSRF only; IDE bearer
 * tokens are accepted on /api/code/** alone, so they never reach this. Responses are private and never cached.
 */
@RestController
@RequestMapping(BoardController.PATH)
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BoardController {

	static final String PATH = "/api/me/boards";

	static final String IMPORT_PATH = PATH + "/import";

	private final BoardService boards;

	record NewBoard(String title, String color, String template, String locale) {
	}

	record Title(String title) {
	}

	record Index(Integer index) {
	}

	record NewList(String title, Integer index) {
	}

	record MoveCards(long toListId) {
	}

	record Sort(String by) {
	}

	record NewLabel(String name, String color) {
	}

	/** {@code boardId} set: append to that board; else a new board titled {@code title}. */
	record Import(Long boardId, String title, String color, List<BoardImport.ImportList> lists) {
	}

	@GetMapping
	ResponseEntity<List<BoardSummary>> list(@AuthenticationPrincipal SessionUser me) {
		return ok(boards.list(me.id()));
	}

	@PostMapping
	ResponseEntity<BoardSummary> create(@AuthenticationPrincipal SessionUser me, @RequestBody NewBoard body) {
		return created(boards.create(me.id(), body.title(), body.color(), body.template(), body.locale()));
	}

	@PostMapping("/import")
	ResponseEntity<BoardSummary> importBoard(@AuthenticationPrincipal SessionUser me, @RequestBody Import body) {
		return created(boards.importBoard(me.id(), new BoardImport(body.title(), body.color(), body.lists()), body.boardId()));
	}

	@GetMapping("/{id}")
	ResponseEntity<BoardDetail> get(@AuthenticationPrincipal SessionUser me, @PathVariable long id) {
		return ok(boards.get(me.id(), id));
	}

	@PatchMapping("/{id}")
	ResponseEntity<BoardSummary> update(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@RequestBody BoardPatch body) {
		return ok(boards.update(me.id(), id, body));
	}

	@PostMapping("/{id}/move")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void move(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @RequestBody Index body) {
		boards.move(me.id(), id, body.index());
	}

	@PostMapping("/{id}/copy")
	ResponseEntity<BoardSummary> copy(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @RequestBody Title body) {
		return created(boards.copy(me.id(), id, body.title()));
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser me, @PathVariable long id) {
		boards.delete(me.id(), id);
	}

	// Lists

	@PostMapping("/{id}/lists")
	ResponseEntity<ListView> createList(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@RequestBody NewList body) {
		return created(boards.createList(me.id(), id, body.title(), body.index()));
	}

	@PatchMapping("/{id}/lists/{listId}")
	ResponseEntity<ListView> updateList(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long listId, @RequestBody ListPatch body) {
		return ok(boards.updateList(me.id(), id, listId, body));
	}

	@PostMapping("/{id}/lists/{listId}/move")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void moveList(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @PathVariable long listId,
			@RequestBody Index body) {
		boards.moveList(me.id(), id, listId, body.index());
	}

	@DeleteMapping("/{id}/lists/{listId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void deleteList(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @PathVariable long listId) {
		boards.deleteList(me.id(), id, listId);
	}

	@PostMapping("/{id}/lists/{listId}/copy")
	ResponseEntity<BoardDetail> copyList(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long listId, @RequestBody Title body) {
		return ok(boards.copyList(me.id(), id, listId, body.title()));
	}

	@PostMapping("/{id}/lists/{listId}/move-cards")
	ResponseEntity<BoardDetail> moveAllCards(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long listId, @RequestBody MoveCards body) {
		return ok(boards.moveAllCards(me.id(), id, listId, body.toListId()));
	}

	@PostMapping("/{id}/lists/{listId}/archive-cards")
	ResponseEntity<BoardDetail> archiveAllCards(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long listId) {
		return ok(boards.archiveAllCards(me.id(), id, listId));
	}

	@PostMapping("/{id}/lists/{listId}/sort")
	ResponseEntity<BoardDetail> sortList(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long listId, @RequestBody Sort body) {
		return ok(boards.sortList(me.id(), id, listId, body.by()));
	}

	// Labels

	@PostMapping("/{id}/labels")
	ResponseEntity<Label> createLabel(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@RequestBody NewLabel body) {
		return created(boards.createLabel(me.id(), id, body.name(), body.color()));
	}

	@PatchMapping("/{id}/labels/{labelId}")
	ResponseEntity<Label> updateLabel(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long labelId, @RequestBody LabelPatch body) {
		return ok(boards.updateLabel(me.id(), id, labelId, body));
	}

	@DeleteMapping("/{id}/labels/{labelId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void deleteLabel(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @PathVariable long labelId) {
		boards.deleteLabel(me.id(), id, labelId);
	}

	static <T> ResponseEntity<T> ok(T body) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
	}

	static <T> ResponseEntity<T> created(T body) {
		return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(body);
	}

}
