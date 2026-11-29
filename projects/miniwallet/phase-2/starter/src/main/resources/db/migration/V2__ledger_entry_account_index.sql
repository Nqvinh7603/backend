-- Lịch sử một tài khoản: WHERE account_id = ? AND id < ? ORDER BY id DESC LIMIT ? đi thẳng theo index này.
create index ledger_entry_account_id_id_idx on ledger_entry (account_id, id desc);
