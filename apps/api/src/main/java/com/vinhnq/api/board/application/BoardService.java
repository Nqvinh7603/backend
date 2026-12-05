package com.vinhnq.api.board.application;

import com.vinhnq.api.board.domain.BoardImport;
import com.vinhnq.api.board.domain.BoardLimitException;
import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.board.domain.BoardViews.BoardDetail;
import com.vinhnq.api.board.domain.BoardViews.BoardSummary;
import com.vinhnq.api.board.domain.BoardViews.CardSummary;
import com.vinhnq.api.board.domain.BoardViews.Label;
import com.vinhnq.api.board.domain.BoardViews.ListView;
import com.vinhnq.api.board.persistence.BoardRepository;
import com.vinhnq.api.board.persistence.CardRepository;
import com.vinhnq.api.board.persistence.CardRepository.SortBy;
import com.vinhnq.api.board.persistence.LabelRepository;
import com.vinhnq.api.board.persistence.ListRepository;
import com.vinhnq.api.board.persistence.Positions;
import com.vinhnq.api.board.persistence.Positions.Scope;
import com.vinhnq.api.shared.domain.InvalidInputException;
import com.vinhnq.api.shared.domain.NotFoundException;
import java.util.List;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A member's private boards, their lists and labels. Every method takes the signed-in member's id and first resolves
 * the board through {@code board.user_id}: someone else's board, list or label is a 404, never a 403, so ids leak
 * nothing. Writes lock the board row for the transaction (ranks and caps are computed under it).
 */
@Service
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BoardService {

	private final BoardRepository boards;

	private final ListRepository lists;

	private final CardRepository cards;

	private final LabelRepository labels;

	private final Positions positions;

	private final BoardFiller filler;

	private final CardCopier copier;

	/** Partial update: null leaves a field unchanged. */
	public record BoardPatch(String title, String color, Boolean starred, Boolean archived) {
	}

	public record ListPatch(String title, Boolean archived) {
	}

	public record LabelPatch(String name, String color) {
	}

	@Transactional(readOnly = true)
	public List<BoardSummary> list(long userId) {
		return boards.all(userId);
	}

	@Transactional
	public BoardSummary create(long userId, String rawTitle, String rawColor, String template, String locale) {
		String title = Inputs.text(rawTitle, BoardLimits.TITLE_MAX, "Title");
		String color = Inputs.boardColor(rawColor == null ? "blue" : rawColor);
		String kind = template == null || template.isBlank() ? Templates.BLANK : template;
		if (!kind.equals(Templates.BLANK) && !kind.equals(Templates.STUDY_6W)) {
			throw new InvalidInputException("Unknown template");
		}
		long id = insertBoard(userId, title, color);
		if (kind.equals(Templates.STUDY_6W)) {
			boolean english = "en".equalsIgnoreCase(locale);
			Templates.studyLabels().forEach((name, labelColor) -> labels.insert(id, name, labelColor));
			filler.fill(id, Templates.study(english), "Checklist");
		}
		return boards.find(userId, id).orElseThrow();
	}

	/** Loads a whole board and marks it as recently opened. */
	@Transactional
	public BoardDetail get(long userId, long boardId) {
		BoardSummary board = boards.find(userId, boardId).orElseThrow(BoardService::boardNotFound);
		boards.touchOpened(boardId);
		return detail(board);
	}

	@Transactional
	public BoardSummary update(long userId, long boardId, BoardPatch patch) {
		BoardSummary board = owned(userId, boardId);
		String title = patch.title() == null ? board.title() : Inputs.text(patch.title(), BoardLimits.TITLE_MAX, "Title");
		String color = patch.color() == null ? board.color() : Inputs.boardColor(patch.color());
		boards.update(boardId, title, color, patch.starred() == null ? board.starred() : patch.starred(),
				patch.archived() == null ? board.archived() : patch.archived());
		return boards.find(userId, boardId).orElseThrow();
	}

	@Transactional
	public void move(long userId, long boardId, Integer index) {
		owned(userId, boardId);
		boards.setPosition(boardId, positions.slot(Scope.BOARD, userId, boardId, Inputs.index(index)));
	}

	/** Deletes the board and, by cascade, its lists, cards, labels, checklists, comments and activity. */
	@Transactional
	public void delete(long userId, long boardId) {
		owned(userId, boardId);
		boards.delete(boardId);
	}

	/** A new board with the same background, labels and open lists and cards (checklists included, notes not). */
	@Transactional
	public BoardSummary copy(long userId, long boardId, String rawTitle) {
		BoardSummary source = owned(userId, boardId);
		String title = Inputs.text(rawTitle, BoardLimits.TITLE_MAX, "Title");
		long copyId = insertBoard(userId, title, source.color());
		copier.copyBoard(boardId, copyId);
		return boards.find(userId, copyId).orElseThrow();
	}

	/** "Import from JSON": into a new board, or appended to {@code intoBoardId} when given. */
	@Transactional
	public BoardSummary importBoard(long userId, BoardImport data, Long intoBoardId) {
		if (data == null) {
			throw new InvalidInputException("Nothing to import");
		}
		long boardId;
		if (intoBoardId != null) {
			owned(userId, intoBoardId);
			boardId = intoBoardId;
		}
		else {
			String title = Inputs.text(data.title(), BoardLimits.TITLE_MAX, "Title");
			boardId = insertBoard(userId, title, Inputs.boardColor(data.color() == null ? "blue" : data.color()));
		}
		filler.fill(boardId, data, "Checklist");
		return boards.find(userId, boardId).orElseThrow();
	}

	// Lists

	@Transactional
	public ListView createList(long userId, long boardId, String rawTitle, Integer index) {
		owned(userId, boardId);
		String title = Inputs.text(rawTitle, BoardLimits.TITLE_MAX, "Title");
		if (lists.count(boardId) >= BoardLimits.LISTS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.LISTS_PER_BOARD + " lists");
		}
		double rank = index == null ? positions.end(Scope.LIST, boardId) : positions.slot(Scope.LIST, boardId, 0, Inputs.index(index));
		long id = lists.insert(boardId, title, rank);
		return lists.find(boardId, id).orElseThrow();
	}

	@Transactional
	public ListView updateList(long userId, long boardId, long listId, ListPatch patch) {
		ListView list = ownedList(userId, boardId, listId);
		String title = patch.title() == null ? list.title() : Inputs.text(patch.title(), BoardLimits.TITLE_MAX, "Title");
		lists.update(listId, title, patch.archived() == null ? list.archived() : patch.archived());
		return lists.find(boardId, listId).orElseThrow();
	}

	@Transactional
	public void moveList(long userId, long boardId, long listId, Integer index) {
		ownedList(userId, boardId, listId);
		lists.setPosition(listId, positions.slot(Scope.LIST, boardId, listId, Inputs.index(index)));
	}

	@Transactional
	public void deleteList(long userId, long boardId, long listId) {
		ownedList(userId, boardId, listId);
		lists.delete(listId);
	}

	/** "Copy list": a new list right after the source with copies of its open cards (labels and checklists kept). */
	@Transactional
	public BoardDetail copyList(long userId, long boardId, long listId, String rawTitle) {
		ownedList(userId, boardId, listId);
		String title = Inputs.text(rawTitle, BoardLimits.TITLE_MAX, "Title");
		if (lists.count(boardId) >= BoardLimits.LISTS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.LISTS_PER_BOARD + " lists");
		}
		if (cards.count(boardId) + cards.openIds(listId).size() > BoardLimits.CARDS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.CARDS_PER_BOARD + " cards");
		}
		int at = indexOf(boardId, listId) + 1;
		long copyId = lists.insert(boardId, title, positions.slot(Scope.LIST, boardId, 0, at));
		copier.copyListCards(boardId, listId, copyId);
		return detail(boards.find(userId, boardId).orElseThrow());
	}

	/** "Move all cards in this list" to the end of another list of the same board. */
	@Transactional
	public BoardDetail moveAllCards(long userId, long boardId, long listId, long toListId) {
		ownedList(userId, boardId, listId);
		ownedList(userId, boardId, toListId);
		if (listId != toListId) {
			cards.moveAll(listId, toListId, positions.end(Scope.CARD, toListId));
		}
		return detail(boards.find(userId, boardId).orElseThrow());
	}

	@Transactional
	public BoardDetail archiveAllCards(long userId, long boardId, long listId) {
		ownedList(userId, boardId, listId);
		cards.archiveAll(listId);
		return detail(boards.find(userId, boardId).orElseThrow());
	}

	@Transactional
	public BoardDetail sortList(long userId, long boardId, long listId, String by) {
		ownedList(userId, boardId, listId);
		SortBy sort;
		try {
			sort = SortBy.valueOf(by == null ? "" : by.toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException ex) {
			throw new InvalidInputException("Sort by due, created or name");
		}
		cards.sort(listId, sort);
		return detail(boards.find(userId, boardId).orElseThrow());
	}

	// Labels

	@Transactional
	public Label createLabel(long userId, long boardId, String rawName, String rawColor) {
		owned(userId, boardId);
		String name = Inputs.optional(rawName == null ? "" : rawName.strip(), BoardLimits.LABEL_NAME_MAX, "Label name");
		String color = Inputs.labelColor(rawColor);
		if (labels.count(boardId) >= BoardLimits.LABELS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.LABELS_PER_BOARD + " labels");
		}
		return labels.find(boardId, labels.insert(boardId, name, color)).orElseThrow();
	}

	@Transactional
	public Label updateLabel(long userId, long boardId, long labelId, LabelPatch patch) {
		owned(userId, boardId);
		Label label = labels.find(boardId, labelId).orElseThrow(() -> new NotFoundException("Label not found"));
		String name = patch.name() == null ? label.name()
				: Inputs.optional(patch.name().strip(), BoardLimits.LABEL_NAME_MAX, "Label name");
		String color = patch.color() == null ? label.color() : Inputs.labelColor(patch.color());
		labels.update(labelId, name, color);
		return labels.find(boardId, labelId).orElseThrow();
	}

	@Transactional
	public void deleteLabel(long userId, long boardId, long labelId) {
		owned(userId, boardId);
		labels.find(boardId, labelId).orElseThrow(() -> new NotFoundException("Label not found"));
		labels.delete(labelId);
	}

	private long insertBoard(long userId, String title, String color) {
		boards.lockUser(userId);
		if (boards.count(userId) >= BoardLimits.BOARDS_PER_USER) {
			throw new BoardLimitException("At most " + BoardLimits.BOARDS_PER_USER + " boards; delete one first");
		}
		return boards.insert(userId, title, color, positions.end(Scope.BOARD, userId));
	}

	private BoardDetail detail(BoardSummary board) {
		List<CardSummary> cardList = cards.summaries(board.id());
		return new BoardDetail(board, lists.all(board.id()), cardList, labels.all(board.id()));
	}

	private int indexOf(long boardId, long listId) {
		List<ListView> open = lists.all(boardId).stream().filter(l -> !l.archived()).toList();
		for (int i = 0; i < open.size(); i++) {
			if (open.get(i).id() == listId) {
				return i;
			}
		}
		return open.size();
	}

	/** Locks the member's board, or 404. */
	private BoardSummary owned(long userId, long boardId) {
		if (!boards.lockOwned(userId, boardId)) {
			throw boardNotFound();
		}
		return boards.find(userId, boardId).orElseThrow();
	}

	private ListView ownedList(long userId, long boardId, long listId) {
		owned(userId, boardId);
		return lists.find(boardId, listId).orElseThrow(() -> new NotFoundException("List not found"));
	}

	static NotFoundException boardNotFound() {
		return new NotFoundException("Board not found");
	}

}
