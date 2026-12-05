package com.vinhnq.api.board.persistence;

import com.vinhnq.api.board.domain.Ranking;
import java.util.List;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * Ranks inside one parent, on the (parent, position) indexes. Callers hold the board row lock, so two moves into the
 * same parent cannot interleave between reading the neighbours and writing the moved row.
 */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class Positions {

	/** Ranked tables and their parent column; table names are constants, never user input. */
	public enum Scope {

		BOARD("board", "user_id", true), LIST("board_list", "board_id", true), CARD("card", "list_id", true),
		CHECKLIST("checklist", "card_id", false), ITEM("checklist_item", "checklist_id", false);

		private final String table;

		private final String parent;

		private final boolean archivable;

		Scope(String table, String parent, boolean archivable) {
			this.table = table;
			this.parent = parent;
			this.archivable = archivable;
		}

	}

	private final JdbcClient jdbc;

	/** After the last row (archived ones included, so a restored row does not jump). */
	public double end(Scope scope, long parentId) {
		return jdbc.sql("select position from " + scope.table + " where " + scope.parent + " = :p order by position desc limit 1")
			.param("p", parentId)
			.query(Double.class)
			.optional()
			.map(max -> max + Ranking.STEP)
			.orElse(Ranking.STEP);
	}

	/**
	 * The rank that puts a row at {@code index} (0 = first) among the open rows of the parent, the row itself
	 * ({@code movingId}, or 0 for a new row) excluded. An index past the end appends.
	 */
	public double slot(Scope scope, long parentId, long movingId, int index) {
		double rank = compute(scope, parentId, movingId, index);
		if (Double.isNaN(rank)) {
			renumber(scope, parentId);
			rank = compute(scope, parentId, movingId, index);
		}
		return rank;
	}

	/** 1024, 2048, … in the current order: one statement, used when two neighbours got too close. */
	public void renumber(Scope scope, long parentId) {
		jdbc.sql("update " + scope.table + " t set position = r.rn * " + Ranking.STEP + " from (select id, row_number() over"
				+ " (order by position, id) rn from " + scope.table + " where " + scope.parent + " = :p) r where t.id = r.id")
			.param("p", parentId)
			.update();
	}

	private double compute(Scope scope, long parentId, long movingId, int index) {
		String open = scope.archivable ? " and not archived" : "";
		String sql = "select position from " + scope.table + " where " + scope.parent + " = :p and id <> :x" + open
				+ " order by position, id offset :o limit :n";
		if (index <= 0) {
			List<Double> first = jdbc.sql(sql).param("p", parentId).param("x", movingId).param("o", 0).param("n", 1)
				.query(Double.class).list();
			return Ranking.between(null, first.isEmpty() ? null : first.getFirst());
		}
		List<Double> around = jdbc.sql(sql).param("p", parentId).param("x", movingId).param("o", index - 1).param("n", 2)
			.query(Double.class).list();
		if (around.isEmpty()) {
			Double last = jdbc.sql("select position from " + scope.table + " where " + scope.parent + " = :p and id <> :x"
					+ open + " order by position desc limit 1")
				.param("p", parentId).param("x", movingId).query(Double.class).optional().orElse(null);
			return Ranking.between(last, null);
		}
		return Ranking.between(around.getFirst(), around.size() > 1 ? around.get(1) : null);
	}

}
