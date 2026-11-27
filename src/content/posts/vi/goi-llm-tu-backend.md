---
title: "Gọi LLM từ backend: timeout, retry, streaming và fallback"
description: "Một lời gọi LLM là một bên thứ ba chậm, hay lỗi và tính tiền theo token. Cách đặt deadline, retry đúng mã lỗi, stream bằng SSE, ngăn LLM kéo sập cả service và duyệt code tích hợp do AI viết."
date: 2026-11-27
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [llm, timeout, retry-backoff, streaming, sse, spring-ai, fallback]
coverIcon: "lucide:bot"
---

> Cụm bài **Backend thời AI**: **1. Gọi LLM từ backend** · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
```mermaid
flowchart LR
  R["Request, deadline 15 s"] --> B["Bulkhead: 20 chỗ"]
  B --> P["Provider chính"]
  P -- "429, 5xx, quá hạn" --> F["Fallback"]
  P -- "stream" --> C["Client qua SSE"]
```

- LLM là bên thứ ba chậm (vài giây tới vài chục giây), hay quá tải, tính tiền theo token: bọc như mọi dependency.
- Đặt một deadline cho cả request; retry chồng nhiều lớp nhân thời gian chờ và hoá đơn.
- Chỉ retry 429, 5xx và lỗi mạng, đọc `retry-after`; lỗi 400 thì sửa request, thử lại vô ích.
- Stream qua SSE cho chữ đầu tiên sớm, nhưng lỗi vẫn có thể tới sau khi đã trả HTTP 200.
- Fallback có thứ tự (model khác, câu trả lời mặc định) và ghi lại mỗi lần dùng nhánh nào.

**Đọc tiếp nếu:** service của bạn sắp gọi một LLM API trong luồng request của người dùng, hoặc bạn sắp duyệt code tích hợp LLM do AI viết.
:::

::::sheet
### LLM là dependency chậm và đắt
- Thời gian tăng theo số token sinh ra: 1–60 s, không phải 50 ms
- Lỗi tạm thời theo tải chung: 429, 5xx, quá tải
- Mỗi lần thử lại là trả tiền token lại
- Kết quả không tất định, có thể bị cắt vì giới hạn token

### Bốn lớp bọc
- **Deadline** tổng cho request, timeout client nhỏ hơn
- **Retry** một lớp, chỉ mã tạm thời, có jitter, theo `retry-after`
- **Bulkhead** riêng cho LLM, không dùng chung thread với checkout
- **Fallback** model khác hoặc câu trả lời mặc định

### Điểm phỏng vấn
- Vì sao không để mặc định retry? → Spring AI mặc định thử tới 10 lần, chờ tới 3 phút.
- Lúc nào chuyển sang job bất đồng bộ? → Khi một lần gọi vượt ~30 s hoặc vượt timeout của proxy.
::::

## 1. Vấn đề thật

Trang đơn hàng gọi LLM để tóm tắt đơn. Một chiều, provider chậm lên 40 giây và trả 429 cho 30% request. Retry mặc định giữ mỗi request hàng phút; 200 thread Tomcat kẹt hết sau 90 giây và API checkout chạy cùng service cũng trả 503.

## 2. Vì sao xảy ra

**Ý chính:** LLM API khác một REST API thường ở thời gian, kiểu lỗi và giá mỗi lần thử; cách bọc vẫn là deadline, retry có giới hạn, bulkhead và fallback.

Thời gian trả lời tỉ lệ với số token model sinh ra. Lỗi đến theo tải chung của provider, không theo request của bạn. Retry thêm một lớp là thời gian chờ nhân lên:

```mermaid
flowchart LR
  U["Người dùng chờ tối đa 15 s"] --> A["Retry của bạn: 3 lần"]
  A --> S["Retry của framework: 10 lần"]
  S --> H["Retry của HTTP client: 3 lần"]
  H --> P["Provider LLM"]
```

Ba lớp như trên là tới 90 lần gọi cho một lần bấm nút. Lỗi này có ở mọi ngôn ngữ: Go, Node.js hay Python SDK đều có retry riêng.

| | REST API thường | LLM API |
| --- | --- | --- |
| Thời gian | 50–300 ms | 1–60 s, tăng theo số token ra |
| Lỗi tạm thời | hiếm | 429 theo token/phút, 5xx, quá tải (Anthropic trả 529) |
| Giá một lần thử | gần 0 | tính theo token, thử lại là trả lại |
| Lỗi giữa chừng | hiếm | stream đã trả 200 vẫn có thể nhận sự kiện lỗi |
| Kết quả | tất định | khác mỗi lần, có thể bị cắt vì giới hạn token |

## 3. Mô hình tư duy

**Ý chính:** coi LLM là dependency chậm, đắt và không chắc chắn; chọn cách gọi theo việc người dùng có đang chờ hay không.

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Gọi đồng bộ, không stream | output ngắn: phân loại, trích xuất JSON, dưới ~5 s | câu trả lời dài cho người đọc |
| Stream qua SSE | chat, người dùng đọc dần từng chữ | phải có JSON trọn vẹn rồi mới dùng được |
| Job bất đồng bộ (202 rồi poll hoặc webhook) | trên ~30 s, tài liệu dài, xử lý hàng loạt | người dùng cần câu trả lời ngay |
| Retry | 429 (theo `retry-after`), 5xx, lỗi kết nối | 400, 401, 403, hết hạn mức chi tiêu tháng |
| Fallback sang model khác | tác vụ chịu được chất lượng thấp hơn | output đã được kiểm chất lượng chỉ với model chính |

Ba quy tắc:

- Một **deadline tổng** cho request; mọi timeout bên trong phải nhỏ hơn nó.
- **Một lớp retry**: số lần thử × timeout mỗi lần < deadline.
- LLM có **bulkhead** riêng (semaphore hoặc pool riêng), để LLM chậm không kéo theo cả service.

## 4. Trong Java

**Ý chính:** Spring AI cho một `ChatClient` gọn; phần việc của bạn là tắt bớt retry, đặt timeout và bọc bulkhead với fallback.

```java
@Service
class OrderSummaryService {
    private final ChatClient chat;
    private final Semaphore llmSlots = new Semaphore(20); // tối đa 20 lời gọi LLM cùng lúc

    OrderSummaryService(ChatClient.Builder builder) {
        this.chat = builder.defaultSystem("Tóm tắt đơn hàng trong 3 câu, tiếng Việt.").build();
    }

    String summarize(String orderText) {
        if (!llmSlots.tryAcquire()) return FALLBACK;            // hết chỗ: trả ngay, không xếp hàng
        try {
            return chat.prompt().user(orderText).call().content();
        } catch (RuntimeException e) {                          // timeout hoặc lỗi sau khi hết retry
            return FALLBACK;
        } finally {
            llmSlots.release();
        }
    }

    static final String FALLBACK = "Chưa có tóm tắt. Xem chi tiết đơn bên dưới.";
}
```

Ngôn ngữ khác: Go dùng `context.WithTimeout` cho cả chuỗi gọi; Node.js dùng `AbortSignal.timeout()`; SDK chính thức của Anthropic mặc định thử lại 2 lần, cộng thêm retry của bạn là thành hai lớp. Cách bọc bên thứ ba nói chung ở [Timeout, retry, circuit breaker và bulkhead](/posts/timeout-retry-va-circuit-breaker).

::::deep[Cấu hình Spring AI: hai lớp retry và timeout]

Spring AI 2.1 (tháng 11/2026) có hai lớp retry cho OpenAI: `spring.ai.retry.*` của framework và `max-retries` của HTTP client. Mặc định của `spring.ai.retry` là 10 lần thử, chờ từ 2 giây, nhân 5 mỗi lần, tối đa 3 phút: hợp với job chạy nền, không hợp với request người dùng đang chờ.

```properties
spring.ai.openai.api-key=${OPENAI_API_KEY}
spring.ai.openai.chat.model=${LLM_MODEL}
# timeout mỗi lời gọi (mặc định 60 s), nhỏ hơn deadline của request
spring.ai.openai.timeout=10s
# giữ một lớp retry: tắt retry của client
spring.ai.openai.max-retries=0
spring.ai.retry.max-attempts=2
spring.ai.retry.backoff.initial-interval=500ms
spring.ai.retry.backoff.multiplier=2
spring.ai.retry.backoff.max-interval=2s
# lỗi 4xx (trừ 429) không thử lại
spring.ai.retry.on-client-errors=false
```

Tên thuộc tính đổi giữa các bản lớn (1.x dùng `spring.ai.openai.chat.options.model`). Kiểm lại trang tài liệu của module provider bạn dùng trước khi chép.
::::

::::deep[Streaming qua SSE: timeout giữa hai chunk và lỗi sau HTTP 200]

```java
@GetMapping(value = "/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
Flux<String> chat(@RequestParam String q) {
    return chat.prompt().user(q).stream().content()
            .timeout(Duration.ofSeconds(10))    // không có chunk nào trong 10 s thì dừng
            .take(Duration.ofSeconds(60))       // tổng thời gian stream tối đa 60 s
            .onErrorResume(e -> Flux.just("\n[Câu trả lời bị gián đoạn, hãy thử lại]"));
}
```

- `timeout(Duration)` của Reactor áp cho chunk đầu và khoảng giữa hai chunk liên tiếp, đúng thứ cần đo với stream.
- Provider có thể trả HTTP 200 rồi gửi sự kiện lỗi giữa stream. Tài liệu của Anthropic ghi rõ SDK không tự retry lỗi trong stream; đã gửi nửa câu cho người dùng thì retry cũng không ghép lại được, nên báo gián đoạn.
- Proxy và load balancer có timeout đọc riêng. Nginx mặc định `proxy_read_timeout 60s` và có buffer: với SSE cần `proxy_buffering off` (xem [Reverse proxy, Nginx](/posts/reverse-proxy-nginx-routing)). Kiểu đẩy dữ liệu một chiều này so với WebSocket ở [Giao tiếp realtime](/posts/giao-tiep-realtime-va-message-broker).
::::

::::deep[Không dùng framework: HttpClient, retry theo `retry-after` và deadline]

```java
static HttpResponse<String> sendWithRetry(HttpClient http, HttpRequest req, Instant deadline)
        throws IOException, InterruptedException {
    for (int attempt = 1; ; attempt++) {
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        int status = res.statusCode();
        boolean retryable = status == 429 || status >= 500;         // 529 quá tải nằm trong >= 500
        if (!retryable || attempt == 3) return res;
        long waitMs = res.headers().firstValue("retry-after")
                .flatMap(OrderSummaryClient::seconds).map(s -> s * 1000)
                .orElse((long) (500 * Math.pow(2, attempt - 1) * (0.5 + Math.random()))); // backoff + jitter
        if (Instant.now().plusMillis(waitMs).isAfter(deadline)) return res; // không kịp deadline thì thôi
        Thread.sleep(waitMs);
    }
}

static Optional<Long> seconds(String value) {
    try { return Optional.of(Long.parseLong(value.trim())); } catch (NumberFormatException e) { return Optional.empty(); }
}
```

- `HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10))` đặt timeout cho cả lần gọi; `HttpClient.newBuilder().connectTimeout(...)` cho bước kết nối.
- Tài liệu lỗi của Anthropic: SDK theo header `x-should-retry` nếu có, không có thì retry 408, 409, 429 và mọi 5xx, backoff 0,5–8 giây. Một 429 do hết hạn mức chi tiêu tháng không có `retry-after` và sẽ lỗi mãi tới khi được mở lại, nên giới hạn số lần thử sau 429.
- Đây là cùng một khung với mọi bên thứ ba ở [Tích hợp bên thứ ba](/posts/tich-hop-api-ben-thu-ba): adapter riêng, timeout, retry, log.
::::

::::deep[Output bị cắt, fallback có thứ tự và job bất đồng bộ]

- Một câu trả lời bị cắt vì chạm giới hạn token vẫn trả HTTP 200. Anthropic trả `stop_reason: "max_tokens"`, OpenAI Chat Completions trả `finish_reason: "length"`. Trong Spring AI: `chatResponse.getResult().getMetadata().getFinishReason()`. Bị cắt thì không coi là thành công, nhất là khi đang chờ JSON.
- Thứ tự fallback hay dùng: cùng model ở region hoặc provider khác → model nhỏ hơn → câu trả lời mặc định hoặc ẩn tính năng. Model dự phòng cần bộ kiểm chất lượng riêng; prompt viết cho model này chưa chắc chạy tốt với model kia.
- Circuit breaker (Resilience4j) mở khi tỉ lệ lỗi hoặc tỉ lệ gọi chậm vượt ngưỡng, để không tiếp tục đốt thread và tiền vào một provider đang sập.
- Tác vụ trên ~30 s (tóm tắt tài liệu dài, xử lý hàng loạt) nên là job: trả `202 Accepted` kèm id, worker gọi LLM, client poll hoặc nhận webhook. Cách làm và idempotency key ở [REST API async job và idempotency key](/posts/rest-api-async-job-va-idempotency-key).
- Chi phí và độ trễ của từng lời gọi, cách cache prompt và chọn model ở [bài 2](/posts/chi-phi-va-do-tre-llm-api).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết adapter LLM rất nhanh nhưng hay để mọi mặc định; bạn phải tự kiểm deadline, số lớp retry và đường lỗi.

**Giao cho AI:** viết adapter quanh `ChatClient`, test với WireMock giả lập 429 có `retry-after`, 500, phản hồi chậm 30 s và stream đứt giữa chừng; sinh dashboard đếm lỗi theo mã.

**Tự kiểm trong code AI viết:**

- [ ] Có một deadline tổng cho request người dùng; timeout của client nhỏ hơn deadline.
- [ ] Chỉ một lớp retry (không chồng SDK, Spring AI và `@Retryable`); số lần thử × timeout < deadline.
- [ ] Không retry 400, 401, 403; 429 đọc `retry-after`.
- [ ] Lời gọi LLM có bulkhead riêng, không dùng chung pool với các API quan trọng.
- [ ] Output bị cắt vì giới hạn token không bị coi là thành công.
- [ ] Stream có timeout giữa hai chunk và xử lý lỗi tới sau HTTP 200.
- [ ] Mỗi lời gọi log model, số token, thời gian và nhánh fallback.

**Prompt mẫu:**

```text
Đây là adapter gọi LLM trong luồng request người dùng, deadline 15 s, service chạy 200 thread.
1. Liệt kê mọi lớp retry đang có (SDK, Spring AI, annotation) và số lần gọi tối đa cho một request.
2. Tính thời gian chờ xấu nhất khi provider trả 429 liên tục.
3. Chỉ ra mã lỗi nào đang bị retry mà không nên.
4. Viết test WireMock: 429 có retry-after 2, 500 hai lần rồi 200, phản hồi chậm 30 s.
Chưa sửa code cho tới khi tôi đồng ý với kết quả 1–3.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: đếm retry trong code AI viết, chọn kiểu gọi, đọc sự cố quá tải.

### Bài 1: Duyệt "retry cho chắc" do AI thêm

AI thêm đoạn dưới, mô tả "thêm retry để chịu lỗi tạm thời của provider". `application.properties` giữ mặc định của Spring AI. Tìm lỗi, nói cách chứng minh, rồi sửa.

```java
@Retryable(retryFor = Exception.class, maxAttempts = 3)
public String classify(String ticket) {
    return chat.prompt().user(ticket).call().content();
}
```

::::deep[Lời giải Bài 1]
- Hai lớp retry chồng nhau: `@Retryable` 3 lần × retry mặc định của Spring AI 10 lần, chờ tới 3 phút mỗi lần. Một ticket có thể giữ thread hàng chục phút.
- `retryFor = Exception.class` thử lại cả 400 (ticket quá dài, request sai): trả tiền token 3 lần cho một lỗi chắc chắn lặp lại.
- Không có deadline: không gì dừng chuỗi chờ khi người dùng đã bỏ đi.
- Chứng minh: test WireMock trả 429 liên tục, đếm số request tới stub và đo thời gian; trả 400 và kiểm chỉ có 1 request.
- Sửa: bỏ `@Retryable`, cấu hình `spring.ai.retry` 2 lần với backoff ngắn như mục 4, timeout 10 s, bulkhead và fallback.
::::

### Bài 2: Chọn giữa hai thiết kế tóm tắt tài liệu

Người dùng tải lên hợp đồng 80 trang, mỗi lần tóm tắt mất 40–70 giây. AI đưa hai phương án: **endpoint đồng bộ có stream SSE** và **job bất đồng bộ** (`202` + id, poll trạng thái). Chọn một, giải thích, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **job bất đồng bộ**. 40–70 s vượt timeout đọc mặc định của nhiều proxy (Nginx 60 s). Người dùng tải lại trang là một lần gọi mới, trả tiền lần nữa. Job lưu kết quả, chạy lại được với idempotency key và tách khỏi thread của web.

Stream hợp hơn khi output là văn bản đọc dần và thời gian dưới khoảng 30 s (chat). Nếu sau này cắt tài liệu thành từng phần và tóm tắt song song cho xong dưới 20 s, có thể quay về đồng bộ có stream.
::::

### Bài 3: Đọc một sự cố

15 phút sau khi bật tính năng "gợi ý trả lời" cho 100% người dùng: p99 của lời gọi LLM từ 4 s lên 38 s, tỉ lệ 429 từ 0 lên 30%. Tomcat 200/200 thread bận, lỗi API checkout (cùng service) 25%. Chẩn đoán, việc làm trong 15 phút tới và sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: vượt rate limit của provider (tính theo token/phút), retry kéo dài mỗi request, LLM dùng chung thread pool với checkout nên kéo cả service xuống.
- 15 phút: tắt tính năng bằng feature flag (hoặc về 10% người dùng), giảm retry; checkout hồi lại ngay khi thread được trả.
- Sửa gốc: bulkhead riêng cho LLM, deadline tổng, một lớp retry theo `retry-after`, circuit breaker, fallback "chưa có gợi ý". Xin tăng rate limit trước khi bật 100%, và bật dần (canary) theo số token/phút đo được.
::::

## Ghi nhớ

- [ ] Giải thích được LLM API khác REST thường ở thời gian, kiểu lỗi, giá mỗi lần thử.
- [ ] Đặt một deadline tổng và tính được số lần gọi tối đa khi retry chồng lớp.
- [ ] Biết mã nào nên retry (429, 5xx, lỗi mạng) và mã nào không (400, 401, 403).
- [ ] Chọn được giữa gọi đồng bộ, stream SSE và job bất đồng bộ.
- [ ] Bọc LLM bằng bulkhead và fallback để LLM chậm không kéo sập service.
- [ ] Duyệt adapter LLM do AI viết theo checklist ở mục 5.

Tham khảo (kiểm tháng 11/2026): [Spring AI ChatClient](https://docs.spring.io/spring-ai/reference/api/chatclient.html), [Spring AI OpenAI Chat (retry, timeout)](https://docs.spring.io/spring-ai/reference/api/chat/openai-chat.html), [Claude API errors](https://platform.claude.com/docs/en/api/errors).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| deadline | /ˈdɛdlaɪn/ | thời hạn tổng cho một request | "Every timeout inside the call chain must be shorter than the request deadline." |
| retry storm | /ˈriːtraɪ stɔːrm/ | cơn bão thử lại | "Three nested retry layers turned one click into ninety calls: a retry storm." |
| jitter | /ˈdʒɪtər/ | độ lệch ngẫu nhiên thêm vào thời gian chờ | "We add jitter to the backoff so clients don't retry in lockstep." |
| bulkhead | /ˈbʌlkhɛd/ | vách ngăn, giới hạn tài nguyên cho một dependency | "LLM calls get their own bulkhead, so a slow provider can't take checkout down." |
| server-sent events | /ˈsɜːrvər sɛnt ɪˈvɛnts/ | luồng sự kiện một chiều từ server qua HTTP | "We stream tokens over server-sent events to cut the time to the first word." |
| fallback | /ˈfɔːlbæk/ | phương án dự phòng | "If the primary model times out, we fall back to a smaller one and log it." |
| overloaded | /ˌoʊvərˈloʊdɪd/ | quá tải | "A 529 means the provider is overloaded, not that our request is wrong." |
