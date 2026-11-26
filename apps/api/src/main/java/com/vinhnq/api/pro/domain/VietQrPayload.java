package com.vinhnq.api.pro.domain;

import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;

/**
 * EMVCo merchant-presented QR (NAPAS VietQR) built from the owner's static payload: point of initiation 01 becomes
 * "12" (dynamic), 54 carries the amount in whole VND, 62/08 the transfer memo; 53 (704) and 58 (VN) stay, tags are
 * written in ascending order and 63 is the CRC16-CCITT-FALSE (poly 0x1021, init 0xFFFF) over everything before it
 * plus "6304". Pure and side-effect free: the base payload comes from configuration, never from code.
 */
public final class VietQrPayload {

	/** NAPAS VietQR GUID inside the merchant account template (tag 38, sub-tag 00). */
	public static final String NAPAS_GUID = "A000000727";

	private VietQrPayload() {
	}

	/** @throws IllegalArgumentException if {@code base} is not a well-formed VietQR payload with a valid CRC */
	public static Map<String, String> parse(String base) {
		if (base == null || base.isBlank()) {
			throw new IllegalArgumentException("empty payload");
		}
		String payload = base.strip();
		Map<String, String> tags = tlv(payload);
		String crc = tags.get("63");
		if (crc == null || !payload.endsWith("6304" + crc)) {
			throw new IllegalArgumentException("payload must end with tag 63 (CRC)");
		}
		String expected = crc16(payload.substring(0, payload.length() - 4));
		if (!expected.equalsIgnoreCase(crc)) {
			throw new IllegalArgumentException("CRC mismatch: expected " + expected);
		}
		if (!"01".equals(tags.get("00"))) {
			throw new IllegalArgumentException("tag 00 must be 01");
		}
		String account = tags.get("38");
		if (account == null || !NAPAS_GUID.equals(tlv(account).get("00"))) {
			throw new IllegalArgumentException("tag 38 must hold the NAPAS GUID " + NAPAS_GUID);
		}
		if (!"704".equals(tags.get("53")) || !"VN".equals(tags.get("58"))) {
			throw new IllegalArgumentException("currency 53 must be 704 and country 58 VN");
		}
		return tags;
	}

	/** The dynamic payload for one order. */
	public static String forOrder(String base, long amountVnd, String memo) {
		if (amountVnd <= 0 || amountVnd > 9_999_999_999L) {
			throw new IllegalArgumentException("amount out of range");
		}
		if (memo == null || !memo.matches("[A-Za-z0-9 ]{1,25}")) {
			throw new IllegalArgumentException("memo must be 1-25 letters, digits or spaces");
		}
		Map<String, String> tags = new TreeMap<>(parse(base));
		tags.remove("63");
		tags.put("01", "12");
		tags.put("54", Long.toString(amountVnd));
		Map<String, String> additional = tags.containsKey("62") ? new TreeMap<>(tlv(tags.get("62"))) : new TreeMap<>();
		additional.put("08", memo);
		tags.put("62", write(additional));
		String body = write(tags) + "6304";
		return body + crc16(body);
	}

	/** Top-level (or template) TLV fields in order of appearance. */
	public static Map<String, String> tlv(String data) {
		Map<String, String> out = new LinkedHashMap<>();
		int i = 0;
		while (i < data.length()) {
			if (i + 4 > data.length()) {
				throw new IllegalArgumentException("truncated TLV at " + i);
			}
			String tag = data.substring(i, i + 2);
			int length;
			try {
				length = Integer.parseInt(data.substring(i + 2, i + 4));
			}
			catch (NumberFormatException ex) {
				throw new IllegalArgumentException("bad length at " + i);
			}
			if (!tag.matches("\\d\\d") || i + 4 + length > data.length()) {
				throw new IllegalArgumentException("bad TLV at " + i);
			}
			if (out.put(tag, data.substring(i + 4, i + 4 + length)) != null) {
				throw new IllegalArgumentException("duplicate tag " + tag);
			}
			i += 4 + length;
		}
		return out;
	}

	private static String write(Map<String, String> tags) {
		StringBuilder out = new StringBuilder();
		tags.forEach((tag, value) -> {
			if (value.length() > 99) {
				throw new IllegalArgumentException("value of tag " + tag + " too long");
			}
			out.append(tag).append(String.format("%02d", value.length())).append(value);
		});
		return out.toString();
	}

	/** CRC16-CCITT-FALSE as 4 uppercase hex digits; "123456789" gives 29B1. */
	public static String crc16(String data) {
		int crc = 0xFFFF;
		for (byte b : data.getBytes(StandardCharsets.UTF_8)) {
			crc ^= (b & 0xFF) << 8;
			for (int bit = 0; bit < 8; bit++) {
				crc = (crc & 0x8000) != 0 ? (crc << 1) ^ 0x1021 : crc << 1;
				crc &= 0xFFFF;
			}
		}
		return String.format("%04X", crc);
	}

}
