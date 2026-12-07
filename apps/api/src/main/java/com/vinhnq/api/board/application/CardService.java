package com.vinhnq.api.board.application;

import com.vinhnq.api.board.domain.BoardLimitException;
import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.board.domain.BoardViews.BoardSummary;
import com.vinhnq.api.board.domain.BoardViews.CardDetail;
import com.vinhnq.api.board.domain.BoardViews.DueCard;
import com.vinhnq.api.board.domain.BoardViews.ListView;
import com.vinhnq.api.board.domain.BoardViews.SearchHit;
import com.vinhnq.api.board.persistence.BoardRepository;
import com.vinhnq.api.board.persistence.CardRepository;
import com.vinhnq.api.board.persistence.CardRepository.CardRow;
import com.vinhnq.api.board.persistence.ChecklistRepository;
import com.vinhnq.api.board.persistence.ChecklistRepository.ChecklistRow;
import com.vinhnq.api.board.persistence.ChecklistRepository.ItemRow;
import com.vinhnq.api.board.persistence.FeedRepository;
import com.vinhnq.api.board.persistence.LabelRepository;
import com.vinhnq.api.board.persistence.ListRepository;
import com.vinhnq.api.board.persistence.Positions;
import com.vinhnq.api.board.persistence.Positions.Scope;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cards of a member's boards: create, edit, move and copy (also to another of the member's boards), checklists, notes
 * and the activity log. Every call names the board, which is locked and checked against the member first; a card,
 * checklist or note that is not on that board is a 404. Every write returns the card as the dialog shows it.
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class CardService {

	private final BoardRepository boards;

	private final ListRepository lists;

	private final CardRepository cards;

	private final LabelRepository labels;

	private final ChecklistRepository checklists;

	private final FeedRepository feed;

	private final Positions positions;

	private final CardCopier copier;

	/**
	 * Partial update: null leaves a field unchanged; for description, cover and the two dates an empty string clears.
	 * {@code labelIds} replaces the card's labels.
	 */
	public record CardPatch(String title, String description, String cover, String startDate, String dueDate,
			Boolean done, Boolean archived, List<Long> labelIds) {
	}

	/** Target of a move or copy; {@code boardId} null = same board. */
	public record Target(Long boardId, long listId, Integer index) {
	}

	public record CopyOptions(String title, boolean keepLabels, boolean keepChecklists, boolean keepComments) {
	}

	@Transactional
	public CardDetail create(long userId, long boardId, long listId, String rawTitle, Integer index) {
		lockBoard(userId, boardId);
		ListView list = lists.find(boardId, listId).orElseThrow(() -> new NotFoundException("List not found"));
		String title = Inputs.text(rawTitle, BoardLimits.CARD_TITLE_MAX, "Title");
		checkCardCap(boardId, 1);
		double rank = index == null ? positions.end(Scope.CARD, listId) : positions.slot(Scope.CARD, listId, 0, Inputs.index(index));
		long id = cards.insert(boardId, listId, title, "", null, null, rank);
		feed.log(id, "created", Map.of("list", list.title()));
		return detail(boardId, id);
	}

	@Transactional(readOnly = true)
	public CardDetail get(long userId, long boardId, long cardId) {
		boards.find(userId, boardId).orElseThrow(BoardService::boardNotFound);
		return detail(boardId, card(boardId, cardId).id());
	}

	@Transactional
	public CardDetail update(long userId, long boardId, long cardId, CardPatch patch) {
		lockBoard(userId, boardId);
		CardRow card = card(boardId, cardId);
		String title = patch.title() == null ? card.title() : Inputs.text(patch.title(), BoardLimits.CARD_TITLE_MAX, "Title");
		String description = patch.description() == null ? card.description()
				: Inputs.optional(patch.description(), BoardLimits.DESCRIPTION_MAX, "Description");
		String cover = patch.cover() == null ? card.cover() : patch.cover().isEmpty() ? null : Inputs.labelColor(patch.cover());
		LocalDate start = patch.startDate() == null ? card.startDate() : Inputs.date(patch.startDate(), "startDate");
		LocalDate due = patch.dueDate() == null ? card.dueDate() : Inputs.date(patch.dueDate(), "dueDate");
		boolean done = patch.done() == null ? card.done() : patch.done();
		boolean archived = patch.archived() == null ? card.archived() : patch.archived();
		cards.update(new CardRow(cardId, boardId, card.listId(), card.listTitle(), title, description, cover, start, due,
				done, archived, card.createdAt(), card.updatedAt()));
		if (patch.labelIds() != null) {
			Set<Long> ids = new LinkedHashSet<>(patch.labelIds());
			for (Long id : ids) {
				if (id == null || labels.find(boardId, id).isEmpty()) {
					throw new NotFoundException("Label not found");
				}
			}
			cards.setLabels(cardId, ids);
		}
		if (!Objects.equals(due, card.dueDate())) {
			feed.log(cardId, "due", payload("due", due == null ? null : due.toString()));
		}
		if (done != card.done()) {
			feed.log(cardId, "done", Map.of("done", String.valueOf(done)));
		}
		if (archived != card.archived()) {
			feed.log(cardId, archived ? "archived" : "restored", Map.of());
		}
		return detail(boardId, cardId);
	}

	/** Moves a card to a list of this board or of another of the member's boards (labels follow by name + colour). */
	@Transactional
	public CardDetail move(long userId, long boardId, long cardId, Target target) {
		long toBoard = target.boardId() == null ? boardId : target.boardId();
		Map<Long, BoardSummary> locked = lockBoards(userId, boardId, toBoard);
		CardRow card = card(boardId, cardId);
		ListView toList = lists.find(toBoard, target.listId()).orElseThrow(() -> new NotFoundException("List not found"));
		if (toBoard != boardId) {
			checkCardCap(toBoard, 1);
			List<Long> mapped = copier.remapLabels(boardId, cards.labelIds(cardId), toBoard);
			cards.move(cardId, toBoard, toList.id(), positions.slot(Scope.CARD, toList.id(), cardId, Inputs.index(target.index())));
			cards.setLabels(cardId, mapped);
			feed.log(cardId, "moved_board", Map.of("fromBoard", locked.get(boardId).title(), "toBoard",
					locked.get(toBoard).title(), "to", toList.title()));
			return detail(toBoard, cardId);
		}
		cards.move(cardId, boardId, toList.id(), positions.slot(Scope.CARD, toList.id(), cardId, Inputs.index(target.index())));
		if (toList.id() != card.listId()) {
			feed.log(cardId, "moved", Map.of("from", card.listTitle(), "to", toList.title()));
		}
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail copy(long userId, long boardId, long cardId, Target target, CopyOptions options) {
		long toBoard = target.boardId() == null ? boardId : target.boardId();
		lockBoards(userId, boardId, toBoard);
		CardRow card = card(boardId, cardId);
		ListView toList = lists.find(toBoard, target.listId()).orElseThrow(() -> new NotFoundException("List not found"));
		String title = options.title() == null ? card.title()
				: Inputs.text(options.title(), BoardLimits.CARD_TITLE_MAX, "Title");
		checkCardCap(toBoard, 1);
		double rank = positions.slot(Scope.CARD, toList.id(), 0, Inputs.index(target.index()));
		long id = copier.copyCard(card, toBoard, toList.id(), rank, title, options.keepLabels(), options.keepChecklists(),
				options.keepComments());
		feed.log(id, "copied", Map.of("from", card.title()));
		return detail(toBoard, id);
	}

	@Transactional
	public void delete(long userId, long boardId, long cardId) {
		lockBoard(userId, boardId);
		cards.delete(card(boardId, cardId).id());
	}

	// Checklists

	@Transactional
	public CardDetail addChecklist(long userId, long boardId, long cardId, String rawTitle) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		String title = Inputs.text(rawTitle, BoardLimits.TITLE_MAX, "Title");
		if (checklists.countChecklists(cardId) >= BoardLimits.CHECKLISTS_PER_CARD) {
			throw new BoardLimitException("A card holds at most " + BoardLimits.CHECKLISTS_PER_CARD + " checklists");
		}
		checklists.insertChecklist(cardId, title, positions.end(Scope.CHECKLIST, cardId));
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail updateChecklist(long userId, long boardId, long cardId, long checklistId, String rawTitle,
			Boolean hideDone) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		ChecklistRow row = checklist(cardId, checklistId);
		String title = rawTitle == null ? row.title() : Inputs.text(rawTitle, BoardLimits.TITLE_MAX, "Title");
		checklists.updateChecklist(checklistId, title, hideDone == null ? row.hideDone() : hideDone);
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail deleteChecklist(long userId, long boardId, long cardId, long checklistId) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		checklist(cardId, checklistId);
		checklists.deleteChecklist(checklistId);
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail addItem(long userId, long boardId, long cardId, long checklistId, String rawText) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		checklist(cardId, checklistId);
		String text = Inputs.text(rawText, BoardLimits.ITEM_MAX, "Item");
		if (checklists.countItems(cardId) >= BoardLimits.CHECKLIST_ITEMS_PER_CARD) {
			throw new BoardLimitException("A card holds at most " + BoardLimits.CHECKLIST_ITEMS_PER_CARD + " checklist items");
		}
		checklists.insertItem(checklistId, cardId, text, false, positions.end(Scope.ITEM, checklistId));
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail updateItem(long userId, long boardId, long cardId, long itemId, String rawText, Boolean done) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		ItemRow item = checklists.findItem(cardId, itemId).orElseThrow(() -> new NotFoundException("Item not found"));
		String text = rawText == null ? item.text() : Inputs.text(rawText, BoardLimits.ITEM_MAX, "Item");
		boolean isDone = done == null ? item.done() : done;
		checklists.updateItem(itemId, text, isDone);
		if (isDone && !item.done()) {
			feed.log(cardId, "item_done", Map.of("text", text));
		}
		return detail(boardId, cardId);
	}

	/** Reorders an item inside its checklist or moves it to another checklist of the same card. */
	@Transactional
	public CardDetail moveItem(long userId, long boardId, long cardId, long itemId, Long toChecklistId, Integer index) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		ItemRow item = checklists.findItem(cardId, itemId).orElseThrow(() -> new NotFoundException("Item not found"));
		long target = toChecklistId == null ? item.checklistId() : checklist(cardId, toChecklistId).id();
		checklists.moveItem(itemId, target, positions.slot(Scope.ITEM, target, itemId, Inputs.index(index)));
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail deleteItem(long userId, long boardId, long cardId, long itemId) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		checklists.findItem(cardId, itemId).orElseThrow(() -> new NotFoundException("Item not found"));
		checklists.deleteItem(itemId);
		return detail(boardId, cardId);
	}

	// Notes ("comments")

	@Transactional
	public CardDetail addComment(long userId, long boardId, long cardId, String rawBody) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		String body = Inputs.text(rawBody, BoardLimits.COMMENT_MAX, "Comment");
		if (feed.countComments(cardId) >= BoardLimits.COMMENTS_PER_CARD) {
			throw new BoardLimitException("A card holds at most " + BoardLimits.COMMENTS_PER_CARD + " comments");
		}
		feed.insertComment(cardId, body);
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail updateComment(long userId, long boardId, long cardId, long commentId, String rawBody) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		if (!feed.updateComment(cardId, commentId, Inputs.text(rawBody, BoardLimits.COMMENT_MAX, "Comment"))) {
			throw new NotFoundException("Comment not found");
		}
		return detail(boardId, cardId);
	}

	@Transactional
	public CardDetail deleteComment(long userId, long boardId, long cardId, long commentId) {
		lockBoard(userId, boardId);
		card(boardId, cardId);
		if (!feed.deleteComment(cardId, commentId)) {
			throw new NotFoundException("Comment not found");
		}
		return detail(boardId, cardId);
	}

	/** Cards of all the member's boards whose title or description contains {@code query} (2..100 characters). */
	@Transactional(readOnly = true)
	public List<SearchHit> search(long userId, String query) {
		String needle = query == null ? "" : query.strip();
		if (needle.length() < 2 || needle.length() > 100) {
			throw new InvalidInputException("Search for 2 to 100 characters");
		}
		return cards.search(userId, needle);
	}

	/**
	 * The "Due soon" strip: open cards due within {@code days} (0..30, default 7) or already overdue, at most
	 * {@code limit} (1..20, default 4). Out-of-range values are clamped rather than rejected.
	 */
	@Transactional(readOnly = true)
	public List<DueCard> due(long userId, Integer days, Integer limit) {
		int window = Math.clamp(days == null ? BoardLimits.DUE_DAYS_DEFAULT : days, 0, BoardLimits.DUE_DAYS_MAX);
		int size = Math.clamp(limit == null ? BoardLimits.DUE_LIMIT_DEFAULT : limit, 1, BoardLimits.DUE_LIMIT_MAX);
		return cards.due(userId, window, size);
	}

	private CardDetail detail(long boardId, long cardId) {
		CardRow card = card(boardId, cardId);
		return new CardDetail(card.id(), card.boardId(), card.listId(), card.listTitle(), card.title(),
				card.description(), card.cover(), card.startDate(), card.dueDate(), card.done(), card.archived(),
				cards.labelIds(cardId), checklists.checklists(cardId), feed.comments(cardId), feed.activity(cardId),
				card.createdAt(), card.updatedAt());
	}

	private CardRow card(long boardId, long cardId) {
		return cards.find(boardId, cardId).orElseThrow(() -> new NotFoundException("Card not found"));
	}

	private ChecklistRow checklist(long cardId, long checklistId) {
		return checklists.findChecklist(cardId, checklistId).orElseThrow(() -> new NotFoundException("Checklist not found"));
	}

	private void lockBoard(long userId, long boardId) {
		if (!boards.lockOwned(userId, boardId)) {
			throw BoardService.boardNotFound();
		}
	}

	/** Locks one or two boards of the member, lower id first (no deadlock between two crossing moves). */
	private Map<Long, BoardSummary> lockBoards(long userId, long first, long second) {
		long low = Math.min(first, second);
		long high = Math.max(first, second);
		lockBoard(userId, low);
		if (high != low) {
			lockBoard(userId, high);
		}
		Map<Long, BoardSummary> result = new HashMap<>();
		result.put(first, boards.find(userId, first).orElseThrow());
		result.put(second, boards.find(userId, second).orElseThrow());
		return result;
	}

	private void checkCardCap(long boardId, int adding) {
		if (cards.count(boardId) + adding > BoardLimits.CARDS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.CARDS_PER_BOARD + " cards");
		}
	}

	private static Map<String, String> payload(String key, String value) {
		Map<String, String> map = new HashMap<>();
		map.put(key, value);
		return map;
	}

}
