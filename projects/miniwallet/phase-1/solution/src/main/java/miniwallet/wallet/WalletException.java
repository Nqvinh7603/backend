package miniwallet.wallet;

import org.springframework.http.HttpStatus;

/** Lỗi nghiệp vụ: mang HTTP status và mã lỗi máy đọc được (trường "code" của ProblemDetail). */
public class WalletException extends RuntimeException {

	private final HttpStatus status;
	private final String code;

	public WalletException(HttpStatus status, String code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public HttpStatus status() {
		return status;
	}

	public String code() {
		return code;
	}

	public static WalletException accountNotFound(long id) {
		return new WalletException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "account " + id + " not found");
	}

	public static WalletException insufficientFunds(long id) {
		return new WalletException(HttpStatus.UNPROCESSABLE_CONTENT, "INSUFFICIENT_FUNDS", "account " + id + " has insufficient funds");
	}

	public static WalletException sameAccount() {
		return new WalletException(HttpStatus.UNPROCESSABLE_CONTENT, "SAME_ACCOUNT", "cannot transfer to the same account");
	}
}
