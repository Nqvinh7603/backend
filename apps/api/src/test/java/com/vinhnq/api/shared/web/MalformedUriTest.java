package com.vinhnq.api.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import com.vinhnq.api.IntegrationTestSupport;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

/** A URI Tomcat cannot decode never reaches Spring: the answer must not be Tomcat's HTML page with its version. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class MalformedUriTest extends IntegrationTestSupport {

	@LocalServerPort
	int port;

	private String raw(String path) throws Exception {
		try (Socket socket = new Socket("127.0.0.1", port)) {
			OutputStream out = socket.getOutputStream();
			out.write(("GET " + path + " HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")
				.getBytes(StandardCharsets.US_ASCII));
			out.flush();
			InputStream in = socket.getInputStream();
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}

	@Test
	void givenUndecodablePercentEscape_whenRequested_then400ProblemJsonWithoutServerInfo() throws Exception {
		String response = raw("/api/%ff");

		assertThat(response).startsWith("HTTP/1.1 400");
		assertThat(response).containsIgnoringCase("Content-Type: application/problem+json");
		assertThat(response).contains("\"status\":400");
		assertThat(response).doesNotContainIgnoringCase("tomcat").doesNotContain("<html").doesNotContain("Exception");
	}

}
