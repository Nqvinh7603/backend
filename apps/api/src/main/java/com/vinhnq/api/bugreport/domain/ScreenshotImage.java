package com.vinhnq.api.bugreport.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.io.ByteArrayOutputStream;
import java.util.Base64;
import java.util.Set;

/**
 * Checks an uploaded screenshot by its bytes, not by what the client claims: PNG, JPEG or WebP magic numbers, at most
 * {@link BugReportLimits#SCREENSHOT_MAX_BYTES}. Metadata that may carry personal data is dropped without decoding the
 * image (no image library, no decompression bomb on a 1-CPU server): JPEG APP1 (EXIF / XMP), APP13 (IPTC) and comment
 * segments; PNG text, eXIf and tIME chunks. WebP is kept as is: the web dialog re-encodes every image through a canvas
 * first, which already drops EXIF; this side is the guard for a client that does not.
 */
public final class ScreenshotImage {

	/** PNG IHDR: refuse absurd sizes so an admin's browser is never asked to decode a 30000 × 30000 image. */
	static final int MAX_SIDE = 10_000;

	private static final byte[] PNG = { (byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n' };

	private static final Set<String> PNG_DROPPED = Set.of("tEXt", "zTXt", "iTXt", "eXIf", "tIME");

	private ScreenshotImage() {
	}

	/** Decodes base64 (a {@code data:image/...;base64,} prefix is allowed) and validates; blank → null. */
	public static Screenshot parse(String base64) {
		if (base64 == null || base64.isBlank()) {
			return null;
		}
		String data = base64.strip();
		int comma = data.indexOf(',');
		if (data.startsWith("data:") && comma > 0) {
			data = data.substring(comma + 1);
		}
		if (data.length() > (BugReportLimits.SCREENSHOT_MAX_BYTES / 3 + 1) * 4 + 4) {
			throw new InvalidInputException("The screenshot is larger than 2 MB");
		}
		byte[] bytes;
		try {
			bytes = Base64.getMimeDecoder().decode(data);
		}
		catch (IllegalArgumentException ex) {
			throw new InvalidInputException("The screenshot is not valid base64");
		}
		return of(bytes);
	}

	public static Screenshot of(byte[] bytes) {
		if (bytes.length > BugReportLimits.SCREENSHOT_MAX_BYTES) {
			throw new InvalidInputException("The screenshot is larger than 2 MB");
		}
		if (startsWith(bytes, PNG)) {
			return new Screenshot("image/png", stripPng(bytes));
		}
		if (bytes.length > 3 && (bytes[0] & 0xff) == 0xff && (bytes[1] & 0xff) == 0xd8 && (bytes[2] & 0xff) == 0xff) {
			return new Screenshot("image/jpeg", stripJpeg(bytes));
		}
		if (bytes.length > 12 && ascii(bytes, 0, 4).equals("RIFF") && ascii(bytes, 8, 4).equals("WEBP")) {
			return new Screenshot("image/webp", bytes);
		}
		throw new InvalidInputException("The screenshot must be a PNG, JPEG or WebP image");
	}

	private static byte[] stripPng(byte[] bytes) {
		ByteArrayOutputStream out = new ByteArrayOutputStream(bytes.length);
		out.write(bytes, 0, PNG.length);
		int pos = PNG.length;
		boolean first = true;
		while (pos + 12 <= bytes.length) {
			long length = readInt(bytes, pos) & 0xffffffffL;
			String type = ascii(bytes, pos + 4, 4);
			long end = pos + 12 + length;
			if (end > bytes.length) {
				throw broken();
			}
			if (first) {
				if (!type.equals("IHDR") || length < 8) {
					throw broken();
				}
				long width = readInt(bytes, pos + 8) & 0xffffffffL;
				long height = readInt(bytes, pos + 12) & 0xffffffffL;
				if (width == 0 || height == 0 || width > MAX_SIDE || height > MAX_SIDE) {
					throw new InvalidInputException("The screenshot is too large (at most 10000 px per side)");
				}
				first = false;
			}
			if (!PNG_DROPPED.contains(type)) {
				out.write(bytes, pos, (int) (end - pos));
			}
			pos = (int) end;
			if (type.equals("IEND")) {
				return out.toByteArray();
			}
		}
		throw broken();
	}

	private static byte[] stripJpeg(byte[] bytes) {
		ByteArrayOutputStream out = new ByteArrayOutputStream(bytes.length);
		out.write(bytes, 0, 2);
		int pos = 2;
		while (pos + 4 <= bytes.length) {
			if ((bytes[pos] & 0xff) != 0xff) {
				throw broken();
			}
			int marker = bytes[pos + 1] & 0xff;
			if (marker == 0xda) {
				// Start of scan: entropy-coded data up to the end, no more metadata segments worth parsing.
				out.write(bytes, pos, bytes.length - pos);
				return out.toByteArray();
			}
			int length = ((bytes[pos + 2] & 0xff) << 8) | (bytes[pos + 3] & 0xff);
			int end = pos + 2 + length;
			if (length < 2 || end > bytes.length) {
				throw broken();
			}
			boolean metadata = marker == 0xe1 || marker == 0xed || marker == 0xfe;
			if (!metadata) {
				out.write(bytes, pos, end - pos);
			}
			pos = end;
		}
		throw broken();
	}

	private static InvalidInputException broken() {
		return new InvalidInputException("The screenshot file is damaged");
	}

	private static boolean startsWith(byte[] bytes, byte[] prefix) {
		if (bytes.length < prefix.length) {
			return false;
		}
		for (int i = 0; i < prefix.length; i++) {
			if (bytes[i] != prefix[i]) {
				return false;
			}
		}
		return true;
	}

	private static int readInt(byte[] bytes, int pos) {
		return ((bytes[pos] & 0xff) << 24) | ((bytes[pos + 1] & 0xff) << 16) | ((bytes[pos + 2] & 0xff) << 8)
				| (bytes[pos + 3] & 0xff);
	}

	private static String ascii(byte[] bytes, int from, int length) {
		StringBuilder text = new StringBuilder(length);
		for (int i = from; i < from + length && i < bytes.length; i++) {
			text.append((char) (bytes[i] & 0xff));
		}
		return text.toString();
	}

}
