// WalletRepository:
// @Lock(LockModeType.PESSIMISTIC_WRITE)
// @Query("select w from Wallet w where w.id = :id")
// Optional<Wallet> findByIdForUpdate(long id);

@Transactional
public void transfer(TransferRequest request) {
    // Lock both rows in id order: concurrent transfers cannot lose updates or deadlock.
    long first = Math.min(request.fromWalletId(), request.toWalletId());
    long second = Math.max(request.fromWalletId(), request.toWalletId());
    Wallet a = walletRepository.findByIdForUpdate(first).orElseThrow(() -> new WalletNotFoundException(first));
    Wallet b = walletRepository.findByIdForUpdate(second).orElseThrow(() -> new WalletNotFoundException(second));
    Wallet from = a.getId().equals(request.fromWalletId()) ? a : b;
    Wallet to = from == a ? b : a;

    from.debit(request.amount());
    to.credit(request.amount());
    // No save(): dirty checking flushes both at commit, or neither is written.
}
