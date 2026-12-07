@Column(nullable = false, precision = 19, scale = 2)
private BigDecimal balance = BigDecimal.ZERO;

public void debit(BigDecimal amount) {
    if (balance.compareTo(amount) < 0) {
        throw new InsufficientBalanceException(id, amount);
    }
    balance = balance.subtract(amount);
}

public void credit(BigDecimal amount) {
    balance = balance.add(amount);
}
