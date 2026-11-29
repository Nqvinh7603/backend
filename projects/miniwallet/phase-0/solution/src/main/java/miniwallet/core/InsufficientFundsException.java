package miniwallet.core;

public class InsufficientFundsException extends WalletException {

	private final Money balance;
	private final Money needed;

	public InsufficientFundsException(String accountId, Money balance, Money needed) {
		super("account " + accountId + " has " + balance + ", needs " + needed);
		this.balance = balance;
		this.needed = needed;
	}

	public Money balance() {
		return balance;
	}

	public Money needed() {
		return needed;
	}

	public Money missing() {
		return needed.minus(balance);
	}
}
