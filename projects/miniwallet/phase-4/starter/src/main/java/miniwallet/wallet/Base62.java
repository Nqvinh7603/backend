package miniwallet.wallet;

/** TODO(lab thiet-ke-url-shortener): base62 với bảng chữ 0-9a-zA-Z: encode(61) = "Z", encode(62) = "10", encode(62^7 - 1) = "ZZZZZZZ". */
public final class Base62 {

	private Base62() {
	}

	public static String encode(long value) {
		throw new UnsupportedOperationException("TODO: encode");
	}

	/** Mã sai ký tự hoặc quá dài: IllegalArgumentException. */
	public static long decode(String code) {
		throw new UnsupportedOperationException("TODO: decode");
	}
}
