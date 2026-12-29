---
title: "Gọi LLM từ backend: timeout, retry, streaming và fallback"
description: "Provider LLM chậm lên 40 giây và trang thanh toán chết theo, dù thanh toán không dùng AI. Cách giới hạn chỗ cho lời gọi LLM, đặt một thời hạn chung, chỉ thử lại ở một lớp, và khi nào nên stream hoặc đẩy sang job."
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
Coi LLM như một đối tác chậm và hay quá tải: cho nó một số chỗ giới hạn, đặt một thời hạn chung cho cả request, và chỉ một lớp được phép thử lại. Hết hạn thì trả câu mặc định, để phần còn lại của trang vẫn chạy. Câu trả lời dài thì stream, việc quá nửa phút thì chuyển sang job.
:::

::::sheet
### LLM API chậm và hay lỗi tạm thời
- Thời gian trả lời tăng theo số token sinh ra, từ 1 tới 60 giây.
- Provider quá tải thì trả lỗi 429 hoặc 5xx.
- Lời gọi đã hết giờ ở phía mình vẫn có thể bị tính tiền.
- Câu trả lời mỗi lần có thể khác, hoặc bị cắt vì chạm giới hạn token.

### Bốn cách bảo vệ service khi gọi LLM
- Đặt một **deadline** chung cho cả request, timeout mỗi lần gọi ngắn hơn.
- Chỉ **retry** lỗi tạm thời ở một lớp, có jitter, theo `retry-after`.
- Dùng **bulkhead** để LLM chậm không chiếm hết thread của thanh toán.
- Chuẩn bị **fallback** là model khác hoặc câu mặc định.

### Điểm phỏng vấn
- Vì sao không để retry mặc định? → Spring AI gọi lại quá nhiều: Anthropic 2 lần, OpenAI 3 lần, Ollama và Mistral tới 10 lần, mỗi lần chờ tới 3 phút.
- Khi nào chuyển sang job bất đồng bộ? → Khi một lần gọi quá khoảng 30 giây hoặc quá timeout của proxy.
::::

Trang đơn hàng có thêm một ô nhỏ: AI tóm tắt đơn trong ba câu. Chạy êm vài tuần. Một buổi chiều provider chậm lên 40 giây và trả 429 cho 30% số lời gọi. Sau 90 giây, cả 200 thread của Tomcat đều đang đứng chờ tóm tắt. API thanh toán nằm chung service, không dính gì tới AI, cũng trả 503.

Thiếu ô tóm tắt thì khách vẫn mua hàng được, còn thanh toán lỗi thì không. Vì vậy việc đầu tiên là tách hai phần này ra, để LLM chậm không làm hỏng thanh toán.

## Giới hạn số lời gọi LLM cùng lúc bằng Semaphore (bulkhead)

Hãy giới hạn số lời gọi LLM chạy cùng lúc. Kỹ thuật này gọi là bulkhead: mỗi dependency chỉ được dùng một phần tài nguyên, nên khi nó chậm thì phần còn lại vẫn chạy. Một `Semaphore` là đủ:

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

Để ý `tryAcquire()` không chờ. Hết chỗ thì trả câu mặc định ngay, vì xếp hàng ở đây cũng giữ thread, và Tomcat lại hết thread như sự cố ở trên. Con số 20 tính từ rate limit của provider và số thread bạn chấp nhận dành cho LLM, chỉnh lại sau khi đo.

Bật virtual thread thì Tomcat không cạn thread nữa, nhưng vẫn cần giới hạn này. Không có nó, lúc provider chậm bạn sẽ gửi đi hàng nghìn lời gọi cùng lúc và nhận thêm nhiều lỗi 429.

## Chỉ retry lời gọi LLM ở một lớp

LLM API lỗi tạm thời nhiều hơn API thường, nên thư viện nào cũng làm sẵn phần thử lại. Rắc rối là bạn thường không biết nó đang làm. SDK của Anthropic tự gọi lại 2 lần, và Spring AI đặt timeout 60 giây cho mỗi lần. Vậy một lần bấm nút có thể giữ thread hơn 3 phút. Với OpenAI, Spring AI mặc định gọi lại 3 lần, còn Ollama và Mistral thì tới 10.

Thêm `@Retryable` của mình ở ngoài nữa là các con số nhân với nhau. Hãy chọn một lớp để thử lại, mình thường để SDK làm vì nó đã biết đọc `retry-after`, rồi hạ số lần xuống bằng `spring.ai.anthropic.max-retries=1`.

Chỉ nên thử lại 429, lỗi 5xx và lỗi mạng. 400 là request sai, gửi lại vẫn sai. Cũng nhớ là khi bên mình hết giờ trước, provider có thể vẫn chạy tới cùng và tính tiền, nên thử lại nhiều thì tốn thêm tiền.

## Đặt deadline chung cho cả request và chuẩn bị fallback

Thay vì chỉnh từng timeout, bắt đầu từ chỗ người dùng chịu chờ bao lâu. Ở trang này là 15 giây cho tất cả, kể cả thử lại:

```mermaid
flowchart LR
  R["Request, deadline 15 s"] --> B["Bulkhead: 20 chỗ"]
  B --> P["Provider chính"]
  P -- "429, 5xx, quá hạn" --> F["Fallback"]
  P -- "stream" --> C["Client qua SSE"]
```

Hai lần gọi, mỗi lần tối đa 7 giây (`spring.ai.anthropic.timeout=7s`), cộng một quãng nghỉ ngắn là vừa. Phép tính này còn thiếu một trường hợp: provider trả `retry-after: 30` thì SDK chờ đúng 30 giây. Muốn chắc chắn không quá 15 giây, chạy lời gọi trong `CompletableFuture` với `orTimeout`. Người dùng được trả lời đúng hạn, còn chỗ trong semaphore thì chỉ trả lại khi lời gọi bên dưới xong hẳn.

Nhánh dự phòng có thể là một model khác, hoặc chỉ một câu "chưa có tóm tắt". Chọn cái nào cũng nên ghi log mỗi lần dùng, nếu không thì trang có thể hiện câu mặc định cả tuần mà không ai biết.

## Chọn chờ kết quả, stream qua SSE hay chạy job nền

Phân loại hay trích JSON thường xong trong vài giây, cứ gọi rồi chờ. Chat thì nên stream qua SSE để người ta đọc dần. Lúc đó HTTP 200 đã gửi đi từ đầu, nên lỗi giữa chừng phải báo bằng một sự kiện riêng, và cần thêm timeout giữa hai đoạn chữ, ví dụ `Flux.timeout(Duration.ofSeconds(10))`. Việc nào quá 30 giây, như đọc một hợp đồng dài, thì trả `202` rồi làm ở nền.

Kiểu nào cũng phải xem lý do model dừng. Chạm giới hạn token thì vẫn là HTTP 200, nhưng câu trả lời bị cắt ngang: Anthropic ghi `stop_reason: "max_tokens"`, OpenAI ghi `finish_reason: "length"`. Nếu lưu đoạn JSON bị cắt đó vào database, có thể vài hôm sau bạn mới phát hiện.

## Bài tập

### Bài 1: Duyệt đoạn @Retryable bọc lời gọi LLM

AI thêm đoạn dưới, mô tả "chịu lỗi tạm thời của provider". App gọi Claude qua Spring AI, cấu hình để mặc định. Tìm lỗi, nêu cách chứng minh, rồi sửa.

```java
@Retryable(includes = Exception.class, maxRetries = 2)
public String classify(String ticket) {
    return chat.prompt().user(ticket).call().content();
}
```

::::deep[Lời giải Bài 1]
`@Retryable` chạy 3 lần, mỗi lần SDK gọi 3 lần, thành 9 lời gọi cho một ticket. Mỗi lời gọi được phép chờ 60 giây, nên một ticket có thể giữ thread hơn 9 phút, trong khi người dùng đã bỏ đi từ lâu.

`includes = Exception.class` còn thử lại cả lỗi 400. SDK biết 400 là vô ích nên không gọi lại, nhưng lớp ngoài vẫn gửi thêm hai lần một request chắc chắn sai.

Để chứng minh, dùng WireMock trả 429 liên tục rồi đếm số request tới nơi. Sau đó cho trả 400 và kiểm chỉ có đúng 1 request.

Sửa: bỏ `@Retryable`, đặt `max-retries` là 1, timeout ngắn, thêm bulkhead và câu mặc định.
::::

### Bài 2: Lời gọi LLM chậm làm Tomcat hết thread

"Gợi ý trả lời" vừa bật cho 100% người dùng được 15 phút. p99 của lời gọi LLM từ 4 giây lên 38 giây, tỉ lệ 429 từ 0 lên 30%. Tomcat bận 200/200 thread, API thanh toán trong cùng service lỗi 25%. Chuyện gì xảy ra, làm gì ngay, sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
Lượng gọi vượt hạn mức token mỗi phút của provider. Các lần thử lại kéo dài mỗi request, và vì dùng chung thread với thanh toán nên kéo cả service xuống.

Việc đầu tiên là tắt tính năng bằng feature flag, hoặc hạ về 10%. Thread được trả lại thì thanh toán hồi ngay.

Sửa gốc là bulkhead riêng, một thời hạn chung, một lớp thử lại, circuit breaker để ngừng gọi khi provider đang hỏng, và câu mặc định "chưa có gợi ý". Trước khi bật lại, xin tăng hạn mức rồi mở dần theo số token mỗi phút đo được.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| deadline | /ˈdɛdlaɪn/ | thời hạn tổng cho một request | "Every timeout inside the call chain must be shorter than the request deadline." |
| retry storm | /ˈriːtraɪ stɔːrm/ | cơn bão thử lại | "Two nested retry layers turned one click into nine calls: a retry storm." |
| jitter | /ˈdʒɪtər/ | độ lệch ngẫu nhiên thêm vào thời gian chờ | "We add jitter to the backoff so clients don't retry in lockstep." |
| bulkhead | /ˈbʌlkhɛd/ | vách ngăn, giới hạn tài nguyên cho một dependency | "LLM calls get their own bulkhead, so a slow provider can't take checkout down." |
| server-sent events | /ˈsɜːrvər sɛnt ɪˈvɛnts/ | luồng sự kiện một chiều từ server qua HTTP | "We stream tokens over server-sent events to cut the time to the first word." |
| fallback | /ˈfɔːlbæk/ | phương án dự phòng | "If the primary model times out, we fall back to a smaller one and log it." |
| overloaded | /ˌoʊvərˈloʊdɪd/ | quá tải | "A 529 means the provider is overloaded, not that our request is wrong." |
