package miniwallet.core;

/** Lỗi nghiệp vụ của ví: caller bắt được, khác với lỗi lập trình. */
public class WalletException extends RuntimeException {

	public WalletException(String message) {
		super(message);
	}
}
