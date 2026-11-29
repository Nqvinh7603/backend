package miniwallet.core;

public class InvalidAmountException extends WalletException {

	public InvalidAmountException(Money amount) {
		super("amount must be positive, got " + amount);
	}
}
