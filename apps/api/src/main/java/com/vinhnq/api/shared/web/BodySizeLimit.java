package com.vinhnq.api.shared.web;

import com.vinhnq.api.shared.error.ProblemWriter;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;

/**
 * Body size check shared by the size-limit filters. A declared Content-Length over the limit is refused at once; a
 * body of unknown length (Transfer-Encoding: chunked) is read up to limit + 1 byte before anything parses it, refused
 * if it goes over, otherwise handed on as an in-memory copy. Form posts are left to Tomcat's maxPostSize (their
 * parameters are parsed from the original stream, which a copy would hide).
 */
public final class BodySizeLimit {

	private BodySizeLimit() {
	}

	/**
	 * @return the request to pass down the chain, or {@code null} when a 413 problem has been written
	 */
	public static HttpServletRequest enforce(HttpServletRequest request, HttpServletResponse response, long maxBytes,
			ProblemWriter problems, String detail) throws IOException {
		long declared = request.getContentLengthLong();
		if (declared > maxBytes) {
			tooLarge(request, response, problems, detail);
			return null;
		}
		if (declared >= 0 || request.getHeader("Transfer-Encoding") == null || isForm(request)) {
			return request;
		}
		byte[] body = readAtMost(request.getInputStream(), maxBytes + 1);
		if (body.length > maxBytes) {
			tooLarge(request, response, problems, detail);
			return null;
		}
		return new BufferedBodyRequest(request, body);
	}

	private static boolean isForm(HttpServletRequest request) {
		String type = request.getContentType();
		return type != null && type.toLowerCase().startsWith(MediaType.APPLICATION_FORM_URLENCODED_VALUE);
	}

	private static byte[] readAtMost(InputStream in, long limit) throws IOException {
		ByteArrayOutputStream out = new ByteArrayOutputStream();
		byte[] buffer = new byte[8192];
		long total = 0;
		int read;
		while (total < limit && (read = in.read(buffer, 0, (int) Math.min(buffer.length, limit - total))) != -1) {
			out.write(buffer, 0, read);
			total += read;
		}
		return out.toByteArray();
	}

	private static void tooLarge(HttpServletRequest request, HttpServletResponse response, ProblemWriter problems,
			String detail) throws IOException {
		problems.write(request, response, HttpStatus.CONTENT_TOO_LARGE, "payload_too_large", detail);
	}

	private static final class BufferedBodyRequest extends HttpServletRequestWrapper {

		private final byte[] body;

		BufferedBodyRequest(HttpServletRequest request, byte[] body) {
			super(request);
			this.body = body;
		}

		@Override
		public int getContentLength() {
			return body.length;
		}

		@Override
		public long getContentLengthLong() {
			return body.length;
		}

		@Override
		public ServletInputStream getInputStream() {
			ByteArrayInputStream in = new ByteArrayInputStream(body);
			return new ServletInputStream() {

				@Override
				public int read() {
					return in.read();
				}

				@Override
				public int read(byte[] b, int off, int len) {
					return in.read(b, off, len);
				}

				@Override
				public boolean isFinished() {
					return in.available() == 0;
				}

				@Override
				public boolean isReady() {
					return true;
				}

				@Override
				public void setReadListener(ReadListener listener) {
					throw new UnsupportedOperationException();
				}
			};
		}

		@Override
		public BufferedReader getReader() {
			String encoding = getCharacterEncoding();
			Charset charset = encoding == null ? StandardCharsets.UTF_8 : Charset.forName(encoding);
			return new BufferedReader(new InputStreamReader(getInputStream(), charset));
		}

	}

}
