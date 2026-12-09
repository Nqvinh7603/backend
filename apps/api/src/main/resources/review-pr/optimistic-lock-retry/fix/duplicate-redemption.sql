-- Optimistic locking for voucher (constant default: metadata-only change on PostgreSQL 11+).
ALTER TABLE voucher ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- Remove existing duplicate (voucher_id, user_id) rows first, or the index build fails.
-- The database enforces "one redemption per user"; the exists() check is only an early error.
CREATE UNIQUE INDEX uq_voucher_redemption_voucher_user ON voucher_redemption (voucher_id, user_id);

-- Application: catch DataIntegrityViolationException on insert -> AlreadyRedeemedException (409).
