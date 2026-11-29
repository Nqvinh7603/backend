package miniwallet.core;

public class SameAccountException extends WalletException {

	public SameAccountException(String accountId) {
		super("cannot transfer from account " + accountId + " to itself");
	}
}
