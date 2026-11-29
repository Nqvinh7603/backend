package miniwallet;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * wallet-service giả, chạy bằng HttpServer của JDK: POST /accounts/{id}/credits với Idempotency-Key.
 * Giống ví thật ở chỗ cùng key chỉ cộng một lần; down = true thì trả 503.
 */
final class FakeWallet {

	private static final Pattern PATH = Pattern.compile("/accounts/(\\d+)/credits");

	final Map<String, Long> creditsByKey = new ConcurrentHashMap<>();
	final AtomicInteger calls = new AtomicInteger();
	final AtomicBoolean down = new AtomicBoolean();
	private final HttpServer server;

	FakeWallet() {
		try {
			server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		server.createContext("/accounts", exchange -> {
			calls.incrementAndGet();
			exchange.getRequestBody().readAllBytes();
			Matcher path = PATH.matcher(exchange.getRequestURI().getPath());
			String key = exchange.getRequestHeaders().getFirst("Idempotency-Key");
			int status;
			if (down.get()) {
				status = 503;
			}
			else if (!"POST".equals(exchange.getRequestMethod()) || !path.matches() || key == null) {
				status = 400;
			}
			else {
				creditsByKey.putIfAbsent(key, Long.parseLong(path.group(1)));
				status = 200;
			}
			exchange.sendResponseHeaders(status, -1);
			exchange.close();
		});
		server.start();
	}

	String baseUrl() {
		return "http://localhost:" + server.getAddress().getPort();
	}
}
