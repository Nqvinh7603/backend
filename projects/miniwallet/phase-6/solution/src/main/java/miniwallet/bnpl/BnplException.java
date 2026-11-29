package miniwallet.bnpl;

import org.springframework.http.HttpStatus;

public class BnplException extends RuntimeException {

	private final HttpStatus status;
	private final String code;

	public BnplException(HttpStatus status, String code, String message) {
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
}
