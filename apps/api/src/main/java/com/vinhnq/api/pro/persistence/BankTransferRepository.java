package com.vinhnq.api.pro.persistence;

import com.vinhnq.api.pro.domain.BankTransfer;
import com.vinhnq.api.shared.domain.PageResult;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Incoming transfers that did not confirm an order on their own (admin queue "Giao dịch chưa khớp"). */
@Repository
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
public class BankTransferRepository {

	private static final String COLUMNS = "id, provider_ref, amount_vnd, memo, order_code, reason, status, received_at, handled_at, handled_by, matched_order, note";

	private final JdbcClient jdbc;

	/** Idempotent on the provider's transaction id: a webhook retry adds nothing. @return true when inserted now */
	public boolean record(String providerRef, long amountVnd, String memo, String orderCode, BankTransfer.Reason reason,
			String note, Instant at) {
		return jdbc.sql("""
				insert into bank_transfer (provider_ref, amount_vnd, memo, order_code, reason, note, received_at)
				values (:ref, :amount, :memo, :code, :reason, :note, :at)
				on conflict (provider_ref) do nothing
				""")
			.param("ref", providerRef)
			.param("amount", amountVnd)
			.param("memo", memo == null ? null : memo.strip().substring(0, Math.min(500, memo.strip().length())))
			.param("code", orderCode == null || orderCode.isEmpty() ? null : orderCode)
			.param("reason", reason.name())
			.param("note", note)
			.param("at", Rows.ts(at))
			.update() == 1;
	}

	public boolean exists(String providerRef) {
		return jdbc.sql("select count(*) from bank_transfer where provider_ref = :ref")
			.param("ref", providerRef)
			.query(Long.class)
			.single() > 0;
	}

	public Optional<BankTransfer> lock(long id) {
		return jdbc.sql("select " + COLUMNS + " from bank_transfer where id = :id for update")
			.param("id", id)
			.query(BankTransferRepository::row)
			.optional();
	}

	/** OPEN → MATCHED / HANDLED. @return false when it was no longer open */
	public boolean close(long id, BankTransfer.Status status, long by, String matchedOrder, String note, Instant at) {
		return jdbc.sql("""
				update bank_transfer set status = :status, handled_at = :at, handled_by = :by, matched_order = :order,
				  note = coalesce(:note, note)
				where id = :id and status = 'OPEN'
				""")
			.param("status", status.name())
			.param("at", Rows.ts(at))
			.param("by", by)
			.param("order", matchedOrder)
			.param("note", note)
			.param("id", id)
			.update() == 1;
	}

	/** {@code openOnly}: the queue; else every row. Newest first, numbered pages. */
	public PageResult<BankTransfer> page(boolean openOnly, int page, int size) {
		String where = openOnly ? " where status = 'OPEN'" : "";
		List<BankTransfer> items = jdbc
			.sql("select " + COLUMNS + " from bank_transfer" + where
					+ " order by received_at desc, id desc offset :offset limit :limit")
			.param("offset", PageResult.offset(page, size))
			.param("limit", size)
			.query(BankTransferRepository::row)
			.list();
		long total = jdbc.sql("select count(*) from bank_transfer" + where).query(Long.class).single();
		return new PageResult<>(items, page, size, total);
	}

	public long countOpen() {
		return jdbc.sql("select count(*) from bank_transfer where status = 'OPEN'").query(Long.class).single();
	}

	private static BankTransfer row(ResultSet rs, int n) throws SQLException {
		return new BankTransfer(rs.getLong("id"), rs.getString("provider_ref"), rs.getLong("amount_vnd"),
				rs.getString("memo"), rs.getString("order_code"), BankTransfer.Reason.valueOf(rs.getString("reason")),
				BankTransfer.Status.valueOf(rs.getString("status")), Rows.instant(rs, "received_at"),
				Rows.instant(rs, "handled_at"), Rows.nullableLong(rs, "handled_by"), rs.getString("matched_order"),
				rs.getString("note"));
	}

}
