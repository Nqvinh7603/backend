package com.vinhnq.api.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import jakarta.servlet.ServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/** Bodies sent with Transfer-Encoding: chunked carry no Content-Length; the size limit must still hold. */
class ChunkedBodyLimitTest extends IntegrationTestSupport {

	@Autowired
	RequestSizeLimitFilter filter;

	/** A request as Tomcat presents a chunked body: Content-Length unknown (-1). */
	private static MockHttpServletRequest chunked(byte[] body) {
		MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/contributions") {

			@Override
			public int getContentLength() {
				return -1;
			}

			@Override
			public long getContentLengthLong() {
				return -1;
			}

		};
		request.addHeader("Transfer-Encoding", "chunked");
		request.setContentType("application/json");
		request.setContent(body);
		return request;
	}

	@Test
	void givenChunkedBodyOverLimit_whenFiltered_then413AndChainNotCalled() throws Exception {
		MockHttpServletResponse response = new MockHttpServletResponse();
		AtomicReference<ServletRequest> reached = new AtomicReference<>();

		filter.doFilter(chunked(("{\"title\":\"" + "x".repeat(70 * 1024) + "\"}").getBytes(StandardCharsets.UTF_8)),
				response, (req, res) -> reached.set(req));

		assertThat(response.getStatus()).isEqualTo(413);
		assertThat(response.getContentAsString()).contains("payload_too_large");
		assertThat(reached.get()).isNull();
	}

	@Test
	void givenSmallChunkedBody_whenFiltered_thenChainReadsTheSameBytes() throws Exception {
		byte[] body = "{\"title\":\"Xin chào\"}".getBytes(StandardCharsets.UTF_8);
		MockHttpServletResponse response = new MockHttpServletResponse();
		AtomicReference<byte[]> read = new AtomicReference<>();

		filter.doFilter(chunked(body), response, (req, res) -> read.set(req.getInputStream().readAllBytes()));

		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(read.get()).isEqualTo(body);
	}

	@Test
	void givenBodyWithContentLength_whenFiltered_thenPassedThroughUnwrapped() throws Exception {
		MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/contributions");
		request.setContent("{}".getBytes(StandardCharsets.UTF_8));
		AtomicReference<ServletRequest> reached = new AtomicReference<>();

		filter.doFilter(request, new MockHttpServletResponse(), (req, res) -> reached.set(req));

		assertThat(reached.get()).isSameAs(request);
	}

}
