// Unchecked: escaping it rolls the transaction back by default.
public static class WalletFrozenException extends RuntimeException {

    public WalletFrozenException(long customerId) {
        super("Wallet of customer " + customerId + " is frozen");
    }
}

// Or keep it checked and say so explicitly on every transactional caller:
// @Transactional(rollbackFor = WalletFrozenException.class)
// public void approve(long refundId, long adminId) throws WalletFrozenException { ... }
