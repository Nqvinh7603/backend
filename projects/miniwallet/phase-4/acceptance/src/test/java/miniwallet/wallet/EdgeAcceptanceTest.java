package miniwallet.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import com.nimbusds.jwt.SignedJWT;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

/**
 * Phase 4 "done": chỉ chủ tài khoản đọc được số dư bằng JWT còn hạn, đúng chữ ký; link nhận tiền base62 trả 302;
 * số dư mới được đẩy xuống trình duyệt qua SSE. Labs: xac-thuc-session-cookie-va-jwt, thiet-ke-url-shortener.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class EdgeAcceptanceTest {

	@LocalServerPort
	int port;

	@Value("${miniwallet.jwt.secret}")
	String secret;

	Api api;
	Tokens tokens;

	@BeforeEach
	void setUp() {
		api = new Api(port);
		tokens = new Tokens(secret);
	}

	static String[] bearer(String token) {
		return new String[] { "Authorization", "Bearer " + token };
	}

	long open(String user, String opening) {
		Api.Response created = api.post("/accounts", Map.of("openingBalance", opening), bearer(tokens.valid(user)));
		assertThat(created.status()).as("POST /accounts").isEqualTo(201);
		return created.body().path("id").asLong();
	}

	@Test
	void authEndpointIssuesAFiveMinuteToken() throws Exception {
		Api.Response issued = api.post("/auth/token", Map.of("username", "an"));
		assertThat(issued.status()).isEqualTo(200);
		SignedJWT jwt = SignedJWT.parse(issued.text("accessToken"));
		assertThat(jwt.getJWTClaimsSet().getSubject()).isEqualTo("an");
		long seconds = (jwt.getJWTClaimsSet().getExpirationTime().getTime() - jwt.getJWTClaimsSet().getIssueTime().getTime()) / 1000;
		assertThat(seconds).isEqualTo(300);
		long account = api.post("/accounts", Map.of("openingBalance", "1.00"), bearer(issued.text("accessToken"))).body().path("id").asLong();
		assertThat(api.get("/accounts/" + account + "/balance", bearer(issued.text("accessToken"))).status()).isEqualTo(200);
	}

	@Test
	void onlyTheOwnerReadsTheBalance() {
		long an = open("an", "1000.00");
		Api.Response owner = api.get("/accounts/" + an + "/balance", bearer(tokens.valid("an")));
		assertThat(owner.status()).isEqualTo(200);
		assertThat(owner.text("balance")).isEqualTo("1000.00");

		assertThat(api.get("/accounts/" + an + "/balance", bearer(tokens.valid("binh"))).status()).as("IDOR").isEqualTo(403);
		String[] spoofed = { "Authorization", "Bearer " + tokens.valid("binh"), "X-User-Id", "an" };
		assertThat(api.get("/accounts/" + an + "/balance", spoofed).status()).as("client header is not identity").isEqualTo(403);
		assertThat(api.get("/accounts/" + an + "/balance").status()).as("no token").isEqualTo(401);
	}

	@Test
	void badTokensAreRejected() {
		long an = open("an", "1000.00");
		String path = "/accounts/" + an + "/balance";
		Api.Response expired = api.get(path, bearer(tokens.expired("an")));
		assertThat(expired.status()).isEqualTo(401);
		assertThat(expired.header("WWW-Authenticate")).startsWith("Bearer");
		assertThat(api.get(path, bearer(tokens.signedWithAnotherKey("an"))).status()).isEqualTo(401);
		assertThat(api.get(path, bearer(tokens.tampered(tokens.valid("binh"), "an"))).status()).isEqualTo(401);
		assertThat(api.get(path, bearer("not-a-jwt")).status()).isEqualTo(401);
	}

	@Test
	void base62UsesDigitsThenLowerThenUpper() {
		assertThat(Base62.encode(0)).isEqualTo("0");
		assertThat(Base62.encode(10)).isEqualTo("a");
		assertThat(Base62.encode(61)).isEqualTo("Z");
		assertThat(Base62.encode(62)).isEqualTo("10");
		assertThat(Base62.encode(3_521_614_606_207L)).isEqualTo("ZZZZZZZ");
		for (long value : new long[] { 1, 999, 123_456_789, Long.MAX_VALUE }) {
			assertThat(Base62.decode(Base62.encode(value))).isEqualTo(value);
		}
	}

	@Test
	void payLinksAreSequentialBase62AndRedirectWith302() {
		long binh = open("binh", "0");
		String token = tokens.valid("binh");
		Api.Response first = api.post("/pay-links", Map.of("accountId", binh, "amount", "150000.00"), bearer(token));
		Api.Response second = api.post("/pay-links", Map.of("accountId", binh, "amount", "90000.00"), bearer(token));
		assertThat(first.status()).isEqualTo(201);
		String code = first.text("code");
		assertThat(first.text("url")).isEqualTo("/p/" + code);
		assertThat(Base62.decode(second.text("code"))).as("sequential ids").isEqualTo(Base62.decode(code) + 1);

		Api.Response open = api.get("/p/" + code);
		assertThat(open.status()).as("302, not 301").isEqualTo(302);
		assertThat(open.header("Location")).isEqualTo("/transfer?to=" + binh + "&amount=150000.00");
		assertThat(api.get("/p/zzzzzzz").status()).isEqualTo(404);

		assertThat(api.post("/pay-links", Map.of("accountId", binh, "amount", "1.00"), bearer(tokens.valid("an"))).status()).as("not your account").isEqualTo(403);
		assertThat(api.post("/pay-links", Map.of("accountId", binh, "amount", "1.00")).status()).isEqualTo(401);
	}

	@Test
	void balanceIsPushedOverSse() throws Exception {
		long an = open("an", "1000000.00");
		long binh = open("binh", "0");
		BlockingQueue<String> data = new LinkedBlockingQueue<>();
		HttpClient client = HttpClient.newHttpClient();
		HttpRequest request = HttpRequest.newBuilder(URI.create(api.base() + "/accounts/" + binh + "/balance/stream"))
			.header("Accept", "text/event-stream")
			.header("Authorization", "Bearer " + tokens.valid("binh"))
			.build();
		CompletableFuture<HttpResponse<Stream<String>>> response = client.sendAsync(request, HttpResponse.BodyHandlers.ofLines());
		HttpResponse<Stream<String>> stream = response.get(10, TimeUnit.SECONDS);
		assertThat(stream.statusCode()).isEqualTo(200);
		assertThat(stream.headers().firstValue("Content-Type")).hasValueSatisfying(type -> assertThat(type).startsWith("text/event-stream"));
		Thread reader = Thread.ofVirtual().start(() -> stream.body().filter(line -> line.startsWith("data:")).forEach(line -> data.add(line.substring(5).trim())));
		try {
			assertThat(data.poll(10, TimeUnit.SECONDS)).as("current balance on connect").isEqualTo("0");
			Api.Response transfer = api.post("/transfers", Map.of("fromAccountId", an, "toAccountId", binh, "amount", "150000.00"), bearer(tokens.valid("an")));
			assertThat(transfer.status()).isEqualTo(201);
			assertThat(data.poll(10, TimeUnit.SECONDS)).as("pushed after transfer").isEqualTo("150000.00");
		}
		finally {
			reader.interrupt();
			client.shutdownNow();
		}
		HttpRequest foreign = HttpRequest.newBuilder(URI.create(api.base() + "/accounts/" + binh + "/balance/stream"))
			.header("Authorization", "Bearer " + tokens.valid("an"))
			.timeout(Duration.ofSeconds(10))
			.build();
		assertThat(HttpClient.newHttpClient().send(foreign, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(403);
	}
}
