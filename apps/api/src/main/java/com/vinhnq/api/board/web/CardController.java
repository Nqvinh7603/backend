package com.vinhnq.api.board.web;

import static com.vinhnq.api.board.web.BoardController.created;
import static com.vinhnq.api.board.web.BoardController.ok;

import com.vinhnq.api.board.application.CardService;
import com.vinhnq.api.board.application.CardService.CardPatch;
import com.vinhnq.api.board.application.CardService.CopyOptions;
import com.vinhnq.api.board.application.CardService.Target;
import com.vinhnq.api.board.domain.BoardViews.CardDetail;
import com.vinhnq.api.board.domain.BoardViews.DueCard;
import com.vinhnq.api.board.domain.BoardViews.SearchHit;
import com.vinhnq.api.shared.security.SessionUser;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Cards of "My boards": every write returns the card as the dialog shows it (front badges are derived from it). */
@RestController
@RequestMapping(BoardController.PATH)
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CardController {

	private final CardService cards;

	record NewCard(long listId, String title, Integer index) {
	}

	record Copy(Long boardId, long listId, Integer index, String title, Boolean keepLabels, Boolean keepChecklists,
			Boolean keepComments) {
	}

	record Text(String text) {
	}

	record Title(String title) {
	}

	record ChecklistPatch(String title, Boolean hideDone) {
	}

	record ItemPatch(String text, Boolean done) {
	}

	record ItemMove(Long checklistId, Integer index) {
	}

	record Body(String body) {
	}

	@GetMapping("/search")
	ResponseEntity<List<SearchHit>> search(@AuthenticationPrincipal SessionUser me, @RequestParam String q) {
		return ok(cards.search(me.id(), q));
	}

	/** {@code GET /api/me/boards/due?days=7&limit=4}: the "Due soon" strip across all of the member's boards. */
	@GetMapping("/due")
	ResponseEntity<List<DueCard>> due(@AuthenticationPrincipal SessionUser me, @RequestParam(required = false) Integer days,
			@RequestParam(required = false) Integer limit) {
		return ok(cards.due(me.id(), days, limit));
	}

	@PostMapping("/{id}/cards")
	ResponseEntity<CardDetail> create(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@RequestBody NewCard body) {
		return created(cards.create(me.id(), id, body.listId(), body.title(), body.index()));
	}

	@GetMapping("/{id}/cards/{cardId}")
	ResponseEntity<CardDetail> get(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @PathVariable long cardId) {
		return ok(cards.get(me.id(), id, cardId));
	}

	@PatchMapping("/{id}/cards/{cardId}")
	ResponseEntity<CardDetail> update(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @RequestBody CardPatch body) {
		return ok(cards.update(me.id(), id, cardId, body));
	}

	@PostMapping("/{id}/cards/{cardId}/move")
	ResponseEntity<CardDetail> move(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @RequestBody Target body) {
		return ok(cards.move(me.id(), id, cardId, body));
	}

	@PostMapping("/{id}/cards/{cardId}/copy")
	ResponseEntity<CardDetail> copy(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @RequestBody Copy body) {
		return created(cards.copy(me.id(), id, cardId, new Target(body.boardId(), body.listId(), body.index()),
				new CopyOptions(body.title(), !Boolean.FALSE.equals(body.keepLabels()),
						!Boolean.FALSE.equals(body.keepChecklists()), Boolean.TRUE.equals(body.keepComments()))));
	}

	@DeleteMapping("/{id}/cards/{cardId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void delete(@AuthenticationPrincipal SessionUser me, @PathVariable long id, @PathVariable long cardId) {
		cards.delete(me.id(), id, cardId);
	}

	// Checklists

	@PostMapping("/{id}/cards/{cardId}/checklists")
	ResponseEntity<CardDetail> addChecklist(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @RequestBody Title body) {
		return created(cards.addChecklist(me.id(), id, cardId, body.title()));
	}

	@PatchMapping("/{id}/cards/{cardId}/checklists/{checklistId}")
	ResponseEntity<CardDetail> updateChecklist(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long checklistId, @RequestBody ChecklistPatch body) {
		return ok(cards.updateChecklist(me.id(), id, cardId, checklistId, body.title(), body.hideDone()));
	}

	@DeleteMapping("/{id}/cards/{cardId}/checklists/{checklistId}")
	ResponseEntity<CardDetail> deleteChecklist(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long checklistId) {
		return ok(cards.deleteChecklist(me.id(), id, cardId, checklistId));
	}

	@PostMapping("/{id}/cards/{cardId}/checklists/{checklistId}/items")
	ResponseEntity<CardDetail> addItem(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long checklistId, @RequestBody Text body) {
		return created(cards.addItem(me.id(), id, cardId, checklistId, body.text()));
	}

	@PatchMapping("/{id}/cards/{cardId}/items/{itemId}")
	ResponseEntity<CardDetail> updateItem(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long itemId, @RequestBody ItemPatch body) {
		return ok(cards.updateItem(me.id(), id, cardId, itemId, body.text(), body.done()));
	}

	@PostMapping("/{id}/cards/{cardId}/items/{itemId}/move")
	ResponseEntity<CardDetail> moveItem(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long itemId, @RequestBody ItemMove body) {
		return ok(cards.moveItem(me.id(), id, cardId, itemId, body.checklistId(), body.index()));
	}

	@DeleteMapping("/{id}/cards/{cardId}/items/{itemId}")
	ResponseEntity<CardDetail> deleteItem(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long itemId) {
		return ok(cards.deleteItem(me.id(), id, cardId, itemId));
	}

	// Notes

	@PostMapping("/{id}/cards/{cardId}/comments")
	ResponseEntity<CardDetail> addComment(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @RequestBody Body body) {
		return created(cards.addComment(me.id(), id, cardId, body.body()));
	}

	@PatchMapping("/{id}/cards/{cardId}/comments/{commentId}")
	ResponseEntity<CardDetail> updateComment(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long commentId, @RequestBody Body body) {
		return ok(cards.updateComment(me.id(), id, cardId, commentId, body.body()));
	}

	@DeleteMapping("/{id}/cards/{cardId}/comments/{commentId}")
	ResponseEntity<CardDetail> deleteComment(@AuthenticationPrincipal SessionUser me, @PathVariable long id,
			@PathVariable long cardId, @PathVariable long commentId) {
		return ok(cards.deleteComment(me.id(), id, cardId, commentId));
	}

}
