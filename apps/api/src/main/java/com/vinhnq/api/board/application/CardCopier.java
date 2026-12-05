package com.vinhnq.api.board.application;

import com.vinhnq.api.board.domain.BoardLimits;
import com.vinhnq.api.board.domain.BoardViews.Checklist;
import com.vinhnq.api.board.domain.BoardViews.ChecklistItem;
import com.vinhnq.api.board.domain.BoardViews.Label;
import com.vinhnq.api.board.domain.BoardViews.ListView;
import com.vinhnq.api.board.domain.Ranking;
import com.vinhnq.api.board.persistence.CardRepository;
import com.vinhnq.api.board.persistence.CardRepository.CardRow;
import com.vinhnq.api.board.persistence.ChecklistRepository;
import com.vinhnq.api.board.persistence.FeedRepository;
import com.vinhnq.api.board.persistence.LabelRepository;
import com.vinhnq.api.board.persistence.ListRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Copies cards (with labels, checklists and optionally notes) inside a board or across two boards of the same member.
 * Callers hold the locks of both boards and have checked the caps. Labels follow by name + colour: a matching label on
 * the target board is reused, a missing one is created (dropped once the target board is at its label cap).
 */
@Component
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class CardCopier {

	private final ListRepository lists;

	private final CardRepository cards;

	private final LabelRepository labels;

	private final ChecklistRepository checklists;

	private final FeedRepository feed;

	/** Labels, then every open list with its open cards, in order. Notes and activity are not copied. */
	void copyBoard(long fromBoard, long toBoard) {
		Map<Long, Long> labelMap = new HashMap<>();
		for (Label label : labels.all(fromBoard)) {
			labelMap.put(label.id(), labels.insert(toBoard, label.name(), label.color()));
		}
		double listRank = 0;
		for (ListView list : lists.all(fromBoard)) {
			if (list.archived()) {
				continue;
			}
			listRank += Ranking.STEP;
			long copyId = lists.insert(toBoard, list.title(), listRank);
			copyOpenCards(fromBoard, list.id(), toBoard, copyId, labelMap);
		}
	}

	/** The open cards of one list appended to another list of the same board. */
	void copyListCards(long boardId, long fromList, long toList) {
		copyOpenCards(boardId, fromList, boardId, toList, null);
	}

	/**
	 * One card to {@code toList} at {@code position}. Returns the new card id.
	 * @param keepLabels labels (mapped when the boards differ)
	 */
	long copyCard(CardRow source, long toBoard, long toList, double position, String title, boolean keepLabels,
			boolean keepChecklists, boolean keepComments) {
		long id = cards.insertCopy(source, toBoard, toList, title, position);
		if (keepLabels) {
			List<Long> ids = cards.labelIds(source.id());
			cards.setLabels(id, source.boardId() == toBoard ? ids : remapLabels(source.boardId(), ids, toBoard));
		}
		if (keepChecklists) {
			copyChecklists(source.id(), id);
		}
		if (keepComments) {
			feed.copyComments(source.id(), id);
		}
		return id;
	}

	/** Label ids of {@code fromBoard} → the matching (or new) labels of {@code toBoard}. */
	List<Long> remapLabels(long fromBoard, List<Long> labelIds, long toBoard) {
		if (labelIds.isEmpty()) {
			return List.of();
		}
		List<Label> target = new ArrayList<>(labels.all(toBoard));
		List<Long> result = new ArrayList<>();
		for (Long labelId : labelIds) {
			Optional<Label> source = labels.find(fromBoard, labelId);
			if (source.isEmpty()) {
				continue;
			}
			Optional<Label> match = target.stream()
				.filter(l -> l.name().equals(source.get().name()) && l.color().equals(source.get().color()))
				.findFirst();
			if (match.isPresent()) {
				result.add(match.get().id());
			}
			else if (target.size() < BoardLimits.LABELS_PER_BOARD) {
				long id = labels.insert(toBoard, source.get().name(), source.get().color());
				target.add(new Label(id, source.get().name(), source.get().color()));
				result.add(id);
			}
		}
		return result;
	}

	private void copyOpenCards(long fromBoard, long fromList, long toBoard, long toList, Map<Long, Long> labelMap) {
		double rank = 0;
		for (CardRow card : cards.openRows(fromBoard, fromList)) {
			rank += Ranking.STEP;
			long id = cards.insertCopy(card, toBoard, toList, card.title(), rank);
			List<Long> ids = cards.labelIds(card.id());
			cards.setLabels(id, labelMap == null ? ids : ids.stream().map(labelMap::get).filter(java.util.Objects::nonNull).toList());
			copyChecklists(card.id(), id);
		}
	}

	private void copyChecklists(long fromCard, long toCard) {
		double rank = 0;
		for (Checklist checklist : checklists.checklists(fromCard)) {
			rank += Ranking.STEP;
			long id = checklists.insertChecklist(toCard, checklist.title(), rank);
			double itemRank = 0;
			for (ChecklistItem item : checklist.items()) {
				itemRank += Ranking.STEP;
				checklists.insertItem(id, toCard, item.text(), item.done(), itemRank);
			}
		}
	}

}
