package miniwallet.core;

public class AccountNotFoundException extends WalletException {

	public AccountNotFoundException(String accountId) {
		super("account " + accountId + " not found");
	}
}
