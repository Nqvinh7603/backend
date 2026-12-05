package com.vinhnq.api.board.application;

import com.vinhnq.api.board.domain.BoardImport;
import com.vinhnq.api.board.domain.BoardImport.ImportCard;
import com.vinhnq.api.board.domain.BoardImport.ImportItem;
import com.vinhnq.api.board.domain.BoardImport.ImportList;
import com.vinhnq.api.board.domain.BoardLimitException;
import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.board.domain.BoardViews.Label;
import com.vinhnq.api.board.domain.Ranking;
import com.vinhnq.api.board.persistence.CardRepository;
import com.vinhnq.api.board.persistence.ChecklistRepository;
import com.vinhnq.api.board.persistence.LabelRepository;
import com.vinhnq.api.board.persistence.ListRepository;
import com.vinhnq.api.board.persistence.Positions;
import com.vinhnq.api.shared.domain.InvalidInputException;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Writes a {@link BoardImport} into a (locked, owned) board: templates and "Import from JSON". Everything is validated
 * before the first insert, so a bad file changes nothing; caps count what the board already holds.
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class BoardFiller {

	private final ListRepository lists;

	private final CardRepository cards;

	private final LabelRepository labels;

	private final ChecklistRepository checklists;

	private final Positions positions;

	void fill(long boardId, BoardImport data, String checklistTitle) {
		List<ImportList> newLists = data.lists() == null ? List.of() : data.lists();
		Set<String> newLabels = validate(boardId, newLists);
		Map<String, Long> labelIds = new HashMap<>();
		for (Label label : labels.all(boardId)) {
			labelIds.putIfAbsent(key(label.name()), label.id());
		}
		int colour = labels.count(boardId);
		for (String name : newLabels) {
			if (!labelIds.containsKey(key(name))) {
				String color = BoardLimits.LABEL_COLORS.get(colour++ % BoardLimits.LABEL_COLORS.size());
				labelIds.put(key(name), labels.insert(boardId, name, color));
			}
		}
		for (ImportList list : newLists) {
			long listId = lists.insert(boardId, list.title().strip(), positions.end(Positions.Scope.LIST, boardId));
			double rank = 0;
			for (ImportCard card : cardsOf(list)) {
				rank += Ranking.STEP;
				long cardId = cards.insert(boardId, listId, card.title().strip(), card.desc() == null ? "" : card.desc().strip(),
						null, Inputs.date(card.due(), "due"), rank);
				if (card.labels() != null) {
					cards.setLabels(cardId, card.labels().stream().filter(n -> n != null && !n.isBlank())
						.map(n -> labelIds.get(key(n))).distinct().toList());
				}
				if (card.checklist() != null && !card.checklist().isEmpty()) {
					long checklistId = checklists.insertChecklist(cardId, checklistTitle, Ranking.STEP);
					double itemRank = 0;
					for (ImportItem item : card.checklist()) {
						itemRank += Ranking.STEP;
						checklists.insertItem(checklistId, cardId, item.t().strip(), Boolean.TRUE.equals(item.done()), itemRank);
					}
				}
			}
		}
	}

	/** Checks every field and cap up front; returns the label names used, in first-seen order. */
	private Set<String> validate(long boardId, List<ImportList> newLists) {
		if (lists.count(boardId) + newLists.size() > BoardLimits.LISTS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.LISTS_PER_BOARD + " lists");
		}
		int cardTotal = 0;
		Set<String> names = new LinkedHashSet<>();
		for (ImportList list : newLists) {
			Inputs.text(list.title(), BoardLimits.TITLE_MAX, "List title");
			for (ImportCard card : cardsOf(list)) {
				cardTotal++;
				Inputs.text(card.title(), BoardLimits.CARD_TITLE_MAX, "Card title");
				Inputs.optional(card.desc(), BoardLimits.DESCRIPTION_MAX, "Description");
				LocalDate ignored = Inputs.date(card.due(), "due");
				if (card.checklist() != null) {
					if (card.checklist().size() > BoardLimits.CHECKLIST_ITEMS_PER_CARD) {
						throw new BoardLimitException(
								"A card holds at most " + BoardLimits.CHECKLIST_ITEMS_PER_CARD + " checklist items");
					}
					for (ImportItem item : card.checklist()) {
						if (item == null) {
							throw new InvalidInputException("Checklist item must not be null");
						}
						Inputs.text(item.t(), BoardLimits.ITEM_MAX, "Checklist item");
					}
				}
				if (card.labels() != null) {
					for (String name : card.labels()) {
						if (name != null && !name.isBlank()) {
							names.add(Inputs.text(name, BoardLimits.LABEL_NAME_MAX, "Label name"));
						}
					}
				}
			}
		}
		if (cards.count(boardId) + cardTotal > BoardLimits.CARDS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.CARDS_PER_BOARD + " cards");
		}
		Set<String> existing = new java.util.HashSet<>();
		labels.all(boardId).forEach(label -> existing.add(key(label.name())));
		long added = names.stream().map(BoardFiller::key).distinct().filter(n -> !existing.contains(n)).count();
		if (existing.size() + added > BoardLimits.LABELS_PER_BOARD) {
			throw new BoardLimitException("A board holds at most " + BoardLimits.LABELS_PER_BOARD + " labels");
		}
		return names;
	}

	private static List<ImportCard> cardsOf(ImportList list) {
		if (list == null) {
			throw new InvalidInputException("List must not be null");
		}
		List<ImportCard> result = list.cards() == null ? List.of() : list.cards();
		if (result.stream().anyMatch(java.util.Objects::isNull)) {
			throw new InvalidInputException("Card must not be null");
		}
		return result;
	}

	private static String key(String name) {
		return name.strip().toLowerCase(Locale.ROOT);
	}

}
