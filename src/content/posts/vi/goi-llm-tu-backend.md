---
title: "Gọi LLM từ backend: timeout, retry, streaming và fallback"
description: "Một lời gọi LLM là một bên thứ ba chậm, hay lỗi và tính tiền theo token. Cách đặt deadline, retry đúng mã lỗi, stream bằng SSE, ngăn LLM kéo sập cả service và duyệt code tích hợp do AI viết."
date: 2026-11-27
area: system-design
level: senior
access: pro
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
- Đặt một **deadline** cho cả request; retry chồng nhiều lớp nhân thời gian chờ và hoá đơn.
- Chỉ retry 429, 5xx và lỗi mạng, đọc `retry-after`; lỗi 400 thì sửa request, thử lại vô ích.
- Stream qua SSE cho chữ đầu sớm, nhưng lỗi có thể tới sau HTTP 200.
- **Fallback** có thứ tự (model khác, câu trả lời mặc định) và ghi lại mỗi lần dùng nhánh nào.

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
- Vì sao không để mặc định retry? → SDK của OpenAI, Anthropic tự gọi lại 2 lần; Spring AI với Ollama, Mistral thử tới 10 lần, chờ tới 3 phút.
- Lúc nào chuyển sang job bất đồng bộ? → Khi một lần gọi vượt ~30 s hoặc vượt timeout của proxy.
::::

## 1. Vấn đề

Trang đơn hàng gọi LLM để tóm tắt đơn. Một chiều, provider chậm lên **40 giây** và trả 429 cho 30% request. Retry mặc định giữ mỗi request hàng phút; sau 90 giây 200 thread Tomcat kẹt hết, API checkout cùng service trả 503.

## 2. Ý chính

LLM API khác REST API thường ở thời gian, kiểu lỗi và giá mỗi lần thử. Cách bọc vẫn quen thuộc: deadline, retry có giới hạn, bulkhead, fallback.

| | REST API thường | LLM API |
| --- | --- | --- |
| Thời gian | 50–300 ms | 1–60 s, tăng theo số token ra |
| Lỗi tạm thời | hiếm | 429 theo token/phút, 5xx, quá tải |
| Giá một lần thử | gần 0 | tính theo token, thử lại là trả lại |
| Lỗi giữa chừng | hiếm | stream đã trả 200 vẫn nhận sự kiện lỗi |

Retry chồng lớp nhân lên: 3 lần của bạn × 10 lần của framework × 3 lần của HTTP client là **90 lần gọi** cho một lần bấm nút.

### 2.1 Gọi kiểu nào?

| Cách làm | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Đồng bộ, không stream | output ngắn: phân loại, trích JSON, dưới ~5 s | câu trả lời dài cho người đọc |
| Stream qua SSE | chat, người dùng đọc dần | cần JSON trọn vẹn mới dùng được |
| Job bất đồng bộ (`202`, poll) | trên ~30 s, tài liệu dài, hàng loạt | người dùng cần trả lời ngay |

Ba quy tắc: một **deadline tổng**, mọi timeout bên trong nhỏ hơn nó; **một lớp retry**, số lần thử × timeout < deadline; LLM có **bulkhead** riêng để LLM chậm không kéo cả service.

## 3. Trong Java

Việc của bạn là bulkhead và fallback.

```java
@Service
class OrderSummaryService {
    private final ChatClient chat;
    private final Semaphore llmSlots = new Semaphore(20);   // tối đa 20 lời gọi LLM cùng lúc

    OrderSummaryService(ChatClient.Builder builder) {
        this.chat = builder.defaultSystem("Tóm tắt đơn hàng trong 3 câu, tiếng Việt.").build();
    }

    String summarize(String orderText) {
        if (!llmSlots.tryAcquire()) return FALLBACK;        // hết chỗ: trả ngay, không xếp hàng
        try {
            return chat.prompt().user(orderText).call().content();
        } catch (RuntimeException e) {                      // timeout hoặc lỗi sau khi hết retry
            return FALLBACK;
        } finally { llmSlots.release(); }
    }
    static final String FALLBACK = "Chưa có tóm tắt. Xem chi tiết đơn bên dưới.";
}
```

Ngôn ngữ khác: Go `context.WithTimeout`, Node.js `AbortSignal.timeout()`. SDK chính thức thường đã có retry mặc định.

::::deep[Retry của Spring AI, output bị cắt và stream]
- Với OpenAI và Anthropic, Spring AI 2 dùng retry của SDK: chỉnh bằng `spring.ai.openai.max-retries`, `spring.ai.anthropic.max-retries`. `spring.ai.retry.*` chỉ áp dụng cho provider khác (Ollama, Mistral), mặc định thử tới 10 lần: hợp job nền, không hợp request người dùng đang chờ. Giữ tối đa 2 lần gọi, timeout nhỏ hơn deadline.
- Câu trả lời bị cắt vì chạm giới hạn token vẫn trả HTTP 200: Anthropic có `stop_reason: "max_tokens"`, OpenAI có `finish_reason: "length"`. Bị cắt thì không coi là thành công, nhất là khi chờ JSON.
- Stream qua SSE cần timeout **giữa hai chunk** (ví dụ `Flux.timeout(Duration.ofSeconds(10))`) và tổng thời gian tối đa; lỗi tới sau HTTP 200 phải gửi thành một sự kiện lỗi cho client.
- Circuit breaker (Resilience4j) mở khi tỉ lệ lỗi hoặc gọi chậm vượt ngưỡng, để không đốt thread và tiền vào provider đang sập.
::::

## 4. Làm việc với AI

**Giao cho AI:** adapter quanh `ChatClient`, test WireMock giả lập 429 có `retry-after`, 500, phản hồi chậm 30 s, stream đứt giữa chừng.

**Tự kiểm trong code AI viết:**

- [ ] Có deadline tổng; timeout của client nhỏ hơn deadline.
- [ ] Chỉ một lớp retry (không chồng SDK, Spring AI và `@Retryable`).
- [ ] Không retry 400, 401, 403; 429 đọc `retry-after`.
- [ ] LLM có bulkhead riêng, không chung pool với API quan trọng.
- [ ] Output bị cắt không bị coi là thành công; mỗi lời gọi log model, token, thời gian, nhánh fallback.

## 5. Bài tập

### Bài 1: Duyệt "retry cho chắc"

AI thêm đoạn dưới, mô tả "chịu lỗi tạm thời của provider". `application.properties` giữ mặc định của Spring AI. Tìm lỗi, nêu cách chứng minh, sửa.

```java
@Retryable(retryFor = Exception.class, maxAttempts = 3)
public String classify(String ticket) {
    return chat.prompt().user(ticket).call().content();
}
```

::::deep[Lời giải Bài 1]
- Hai lớp retry chồng nhau: `@Retryable` 3 lần × 3 lần gọi của SDK là 9 lần gọi. Một ticket có thể giữ thread hàng chục phút.
- `retryFor = Exception.class` thử lại cả 400: trả tiền token 3 lần cho một lỗi chắc chắn lặp lại.
- Không có deadline: không gì dừng chuỗi chờ khi người dùng đã bỏ đi.
- Chứng minh: WireMock trả 429 liên tục, đếm số request tới stub và đo thời gian; trả 400 và kiểm chỉ có 1 request.
- Sửa: bỏ `@Retryable`, đặt `max-retries: 1` (2 lần gọi), timeout 10 s, bulkhead và fallback.
::::

### Bài 2: Đọc sự cố

15 phút sau khi bật "gợi ý trả lời" cho 100% người dùng: p99 lời gọi LLM từ 4 s lên 38 s, tỉ lệ 429 từ 0 lên 30%. Tomcat 200/200 thread bận, lỗi API checkout (cùng service) 25%. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** vượt rate limit của provider (token/phút), retry kéo dài mỗi request, LLM chung thread pool với checkout nên kéo cả service xuống.
- **15 phút:** tắt tính năng bằng feature flag (hoặc về 10%); checkout hồi lại ngay khi thread được trả.
- **Sửa gốc:** bulkhead riêng, deadline tổng, một lớp retry theo `retry-after`, circuit breaker, fallback "chưa có gợi ý". Xin tăng rate limit trước, rồi bật dần theo số token/phút đo được.
::::

## Tóm tắt

- LLM là dependency chậm, đắt, hay quá tải: bọc như mọi bên thứ ba.
- Một deadline tổng, một lớp retry.
- Retry 429 (theo `retry-after`), 5xx, lỗi mạng; không retry 400.
- Bulkhead riêng và fallback để LLM chậm không kéo sập service.

Đọc thêm: [Phần 2: Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api).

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
