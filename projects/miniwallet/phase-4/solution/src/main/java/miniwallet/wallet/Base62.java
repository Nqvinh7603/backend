package miniwallet.wallet;

/** Base62 với bảng chữ 0-9a-zA-Z: encode(61) = "Z", encode(62) = "10", encode(62^7 - 1) = "ZZZZZZZ". */
public final class Base62 {

	private static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

	private Base62() {
	}

	public static String encode(long value) {
		if (value < 0) {
			throw new IllegalArgumentException("negative: " + value);
		}
		if (value == 0) {
			return "0";
		}
		StringBuilder out = new StringBuilder();
		while (value > 0) {
			out.append(ALPHABET.charAt((int) (value % 62)));
			value /= 62;
		}
		return out.reverse().toString();
	}

	public static long decode(String code) {
		if (code == null || code.isEmpty() || code.length() > 11) {
			throw new IllegalArgumentException("bad code: " + code);
		}
		long value = 0;
		for (char c : code.toCharArray()) {
			int digit = ALPHABET.indexOf(c);
			if (digit < 0) {
				throw new IllegalArgumentException("bad code: " + code);
			}
			value = Math.multiplyExact(value, 62) + digit;
		}
		return value;
	}
}
