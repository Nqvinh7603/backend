package com.vinhnq.api.credentials.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

/**
 * At least 10 characters, at most 72 UTF-8 bytes (bcrypt's input limit), not a well-known password, not a single
 * repeated character, and not the email itself.
 */
public final class PasswordPolicy {

	public static final int MIN_LENGTH = 10;

	public static final int MAX_BYTES = 72;

	private static final Set<String> COMMON = Set.of("1234567890", "0123456789", "12345678910", "123456789a",
			"1234567890a", "123123123123", "987654321a", "1122334455", "1q2w3e4r5t", "1qaz2wsx3edc", "zaq12wsxcde",
			"qwertyuiop", "qwerty1234", "qwerty123456", "asdfghjkl1", "zxcvbnm123", "qazwsxedc123", "abcd123456",
			"abc1234567", "password12", "password123", "password1!", "passw0rd123", "p@ssw0rd123", "iloveyou12",
			"welcome123", "admin12345", "administrator", "letmein123", "changeme123", "trustno1234", "football123",
			"baseball12", "sunshine12", "princess12", "superman123", "dragon1234", "monkey12345", "matkhau123",
			"matkhau1234", "anhyeuem123", "emyeuanh123", "vietnam123", "hanoi12345", "saigon12345", "backend123",
			"java123456", "springboot");

	private PasswordPolicy() {
	}

	public static void check(String password, String email) {
		if (password == null || password.length() < MIN_LENGTH) {
			throw new InvalidInputException("Mật khẩu cần ít nhất " + MIN_LENGTH + " ký tự");
		}
		if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
			throw new InvalidInputException("Mật khẩu quá dài (tối đa " + MAX_BYTES + " byte)");
		}
		String lower = password.toLowerCase(Locale.ROOT);
		if (COMMON.contains(lower) || lower.chars().distinct().count() == 1) {
			throw new InvalidInputException("Mật khẩu này quá phổ biến, hãy chọn mật khẩu khác");
		}
		if (email != null && lower.equals(email.strip().toLowerCase(Locale.ROOT))) {
			throw new InvalidInputException("Mật khẩu không được trùng với email");
		}
	}

}
