package miniwallet.core;

/** Một dòng sổ cái: tiền vào (dương) hoặc ra (âm) của một tài khoản trong một lần chuyển. */
public record LedgerEntry(long transferId, String accountId, Money amount) {
}
