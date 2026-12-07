// Controller: the user id comes from the session, never from the request body.
@PostMapping("/api/wallets/transfers")
public void transfer(@AuthenticationPrincipal AppUser user, @Valid @RequestBody TransferRequest request) {
    walletService.transfer(user.id(), request);
}

@Transactional
public void transfer(long userId, TransferRequest request) {
    if (request.fromWalletId().equals(request.toWalletId())) {
        throw new IllegalArgumentException("Cannot transfer to the same wallet");
    }
    // 404 for "not yours" and "does not exist" alike: valid wallet ids do not leak.
    Wallet from = walletRepository.findByIdAndOwnerId(request.fromWalletId(), userId)
            .orElseThrow(() -> new WalletNotFoundException(request.fromWalletId()));
    Wallet to = walletRepository.findById(request.toWalletId())
            .orElseThrow(() -> new WalletNotFoundException(request.toWalletId()));
    from.debit(request.amount());
    to.credit(request.amount());
}
