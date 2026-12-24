-- Optimistic locking for voucher (constant default: metadata-only change on PostgreSQL 11+).
ALTER TABLE voucher ADD COLUMN version BIGINT NOT NULL DEFAULT 0; ##ok-4

-- Speeds up the "one redemption per user" check. voucher_redemption has ~40k rows, the build takes < 1 s.
CREATE INDEX idx_voucher_redemption_voucher_user ON voucher_redemption (voucher_id, user_id); ##duplicate-redemption
