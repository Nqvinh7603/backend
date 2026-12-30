---
title: "Observability cho LLM call: trace, token, chi phí và chất lượng"
description: "Hoá đơn LLM từ 1.200 lên 9.800 USD trong một tháng, log chỉ có đường dẫn và 4,2 giây. Mỗi lời gọi cần ghi thêm gì, số nào để ở metric, số nào để ở trace, và vì sao câu hỏi của khách mặc định không được ghi."
date: 2026-11-27
area: devops-tooling
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [observability, opentelemetry, llm, token-usage, micrometer, spring-ai, cost]
coverIcon: "opentelemetry"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · [2. Chi phí và độ trễ LLM API](/posts/chi-phi-va-do-tre-llm-api) · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · **7. Observability cho LLM call** · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
Cùng một endpoint, request này tốn 800 token, request kia 40.000, nên đo thời gian thôi thì không biết tiền đi đâu. Mỗi lời gọi LLM cần ghi số token vào ra, model, tính năng nào gọi và đang chạy prompt bản mấy. Những thứ ít giá trị thì làm nhãn cho metric, mã người dùng và hội thoại để ở trace, còn nội dung thì mặc định không ghi.
:::

::::sheet
### Các trường cần ghi cho mỗi LLM call
| Trường | Ví dụ |
| --- | --- |
| model yêu cầu / model trả về | `ten-model-latest` / `ten-model-2026-09-12` |
| token vào, ra, đọc từ cache | 3.200 / 450 / 2.800 |
| thời gian, thời gian tới token đầu | 4,2 s / 0,6 s |
| `finish_reason` | `stop`, `length`, `tool_calls` |
| feature, phiên bản prompt | `support-reply`, `v7` |

### Tên span theo OpenTelemetry GenAI
Span có tên `{gen_ai.operation.name} {gen_ai.request.model}` và kind `CLIENT`. Bộ tên này còn ở trạng thái Development nên có thể đổi.

- Model: `gen_ai.provider.name`, `gen_ai.request.model`
- Token: `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`

### Ghi nội dung prompt và câu trả lời
OpenTelemetry chỉ ghi `gen_ai.input.messages` và `gen_ai.output.messages` khi bạn bật. Spring AI để `log-prompt` và `log-completion` mặc định là `false`.

### Ghi nhớ
- Nhãn metric phải có ít giá trị, còn id để ở trace.
- Lưu số token rồi tính tiền từ bảng giá.
- Theo dõi tỉ lệ `finish_reason = length`.
### Điểm phỏng vấn
- Request nào tốn tiền nhất? → Mở trace, xem số token từng span.
- Làm sao biết prompt mới tệ hơn? → So metric theo `prompt_version`.
- Có ghi prompt vào log không? → Mặc định không. Khi cần thì lấy mẫu, che PII, đặt hạn xoá.
### Lỗi thường gặp
- Gắn `user_id` vào nhãn metric.
- Bật ghi toàn bộ prompt ở production.
- Chỉ đo thời gian, không đo token.
::::

Hoá đơn LLM tháng trước là 1.200 USD, tháng này 9.800. Mở log ra tìm, dòng nào cũng giống nhau: `POST /support/reply 200 4.2s`. Team mất ba ngày mới tìm ra nguyên nhân là prompt bản `v7`: bản này gửi kèm cả lịch sử hội thoại ở mỗi lượt, nên một phiên 30 lượt có lúc gửi 40.000 token cho một câu hỏi.

## Các trường cần ghi cho mỗi LLM call

**Giá của từng LLM call chênh nhau hàng chục lần mà nhìn từ ngoài vẫn y hệt, nên phải ghi số token, tính năng và bản prompt của mỗi lần gọi.**

| Trường | Lấy ở đâu | Cho biết |
| --- | --- | --- |
| Token vào, token ra | Provider trả sẵn | Lần gọi này tốn bao nhiêu |
| `finish_reason` | Provider trả sẵn | Model tự dừng hay bị cắt vì chạm giới hạn |
| Tính năng, `prompt_version` | Bạn tự gắn | Ai gọi, prompt bản mấy. Lỗi của `v7` sẽ hiện ra trong vài phút |

Một câu hỏi của khách thường thành nhiều lời gọi. Trace nối chúng lại để thấy lượt nào dùng nhiều token:

```mermaid
flowchart LR
  H["HTTP span"] --> R["retrieval span"]
  H --> C["chat span<br/>model, token vào/ra"]
  C --> T["execute_tool span"]
  C --> M["metric: token, thời gian<br/>theo feature + prompt"]
```

OpenTelemetry có bộ tên chung bắt đầu bằng `gen_ai.`, nhưng chưa ổn định và đã đổi vài lần. Trước khi vẽ dashboard hãy mở `/actuator/prometheus` xem tên thật mà thư viện của bạn phát ra.

## Chọn nhãn cho metric token trong Micrometer

**Nhãn của metric chỉ nên có ít giá trị, vì mỗi tổ hợp nhãn là một chuỗi số liệu Prometheus phải giữ trong bộ nhớ.**

Spring AI đã tự đo thời gian và token. Bạn thêm một advisor nhỏ cho hai nhãn nghiệp vụ:

```java
class LlmUsageAdvisor implements CallAdvisor {
    private final MeterRegistry meters;
    LlmUsageAdvisor(MeterRegistry meters) { this.meters = meters; }
    public String getName() { return "llm-usage"; }
    public int getOrder() { return 0; }          // nằm trong vòng tool: chạy ở mỗi lượt gọi model
    public ChatClientResponse adviseCall(ChatClientRequest req, CallAdvisorChain chain) {
        ChatClientResponse res = chain.nextCall(req);
        Usage u = res.chatResponse().getMetadata().getUsage();
        Tags tags = Tags.of(
            "feature", String.valueOf(req.context().getOrDefault("feature", "unknown")),
            "prompt_version", String.valueOf(req.context().getOrDefault("prompt_version", "unknown")),
            "model", res.chatResponse().getMetadata().getModel());
        meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
        meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
        Long cached = u.getCacheReadInputTokens();   // đã nằm trong input, giá rẻ hơn nên đếm riêng
        if (cached != null) meters.counter("llm.tokens", tags.and("type", "cache_read")).increment(cached);
        return res;
    }
}
// Gọi: .advisors(a -> a.param("feature", "support-reply").param("prompt_version", "v7"))
```

Có 50.000 người dùng mà đưa `user_id` vào nhãn thì số chuỗi có thể tăng tới 50.000 lần.

| | Metric | Trace |
| --- | --- | --- |
| Gắn gì | Tính năng, bản prompt, model | Mã người dùng, mã hội thoại |
| Trả lời câu | "Tính năng nào tốn nhất?" | "Vì sao request này 40.000 token?" |

## Tính chi phí LLM từ số token và đặt cảnh báo

**Chỉ ghi số token, để bảng giá ở dashboard và nhân lúc xem. Ghi sẵn số USD thì khi provider đổi giá, số tiền ghi ra bị sai.**

Nên đặt ba cảnh báo:

- Tính năng dùng quá 150% mức trung bình 7 ngày. Với bản `v7`, cảnh báo này được gửi ngay ngày đầu.
- Tỉ lệ câu trả lời bị cắt (`finish_reason = length`).
- Số lượt gọi model trong một request, tăng vọt khi agent gọi tool lặp đi lặp lại.

## Không ghi nội dung prompt vào log production

**Prompt có tên, số điện thoại, có khi cả bệnh án, còn log thì nhiều người xem được. Trên production hãy giữ `log-prompt` và `log-completion` là `false`.**

Đó cũng là mặc định của Spring AI. Khi cần mẫu để chấm chất lượng:

1. Lấy khoảng 1 tới 5% cuộc gọi và che thông tin cá nhân.
2. Cất ở một bảng riêng có hạn xoá 14 tới 30 ngày, kèm `response.id` để nối về trace.

Cách này bất tiện hơn bật một cấu hình, nhưng bạn trả lời được khi khách hỏi dữ liệu của họ nằm đâu.

## Bài tập

### Bài 1: Đo chi phí LLM theo từng người dùng

AI viết đoạn này để "đo chi phí từng người dùng". Một tuần sau Prometheus dùng 14 GB RAM. Tìm lỗi và sửa.

```java
meters.counter("llm.tokens",
    "user", req.context().get("userId").toString(),
    "question", userText.substring(0, Math.min(80, userText.length())),
    "model", model).increment(u.getTotalTokens());
```

::::deep[Lời giải Bài 1]
`user` và `question` có vô số giá trị. 50.000 người dùng, mỗi người gõ mỗi câu một khác, thành hàng triệu chuỗi số liệu.

Câu hỏi của khách còn nằm luôn trong hệ metric, nơi không ai che thông tin cá nhân và cũng không có hạn xoá.

Hai lỗi nhỏ hơn: `getTotalTokens()` gộp token vào với token ra nên không tính ra tiền được, vì giá hai loại khác nhau. `get("userId").toString()` ném `NullPointerException` khi thiếu.

Sửa: nhãn chỉ còn `feature`, `prompt_version`, `model`, `type`. Chi phí theo người dùng thì cộng dồn vào một bảng `llm_usage(user_id, day, input_tokens, output_tokens)`, hoặc lấy từ trace.
::::

### Bài 2: Token đầu ra tăng sau khi đổi phiên bản prompt

Chiều thứ Năm, `prompt_version` chuyển từ `v12` sang `v13`. Token ra p95 từ 420 lên 1.024, tỉ lệ `finish_reason = length` từ 0,5% lên 38%, thời gian p95 từ 4 giây lên 11 giây. Các con số này cho biết điều gì, và bạn xử lý thế nào?

::::deep[Lời giải Bài 2]
Con số 1.024 tròn quá, đó là `max_tokens`. Prompt `v13` làm model viết dài hơn hẳn, có thể vì ai đó xoá mất câu "trả lời tối đa 5 câu". 38% câu trả lời bị cắt ngang, và viết nhiều hơn thì lâu hơn.

Trong 15 phút đầu, chuyển cờ `prompt_version` về `v12`. Đây là lý do nên để prompt bật tắt được bằng cấu hình, khỏi chờ deploy.

Sửa gốc: so hai bản prompt, chạy lại tập câu hỏi vàng có kiểm cả độ dài, và đặt cảnh báo khi tỉ lệ `length` vượt 5%.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| token usage | /ˈtəʊkən ˈjuːsɪdʒ/ | số token đã dùng | "We track token usage per feature and per prompt version." |
| cardinality | /ˌkɑːdɪˈnælɪti/ | số giá trị khác nhau của một nhãn | "User ID is a high-cardinality label, so it goes on the trace, not the metric." |
| semantic conventions | /sɪˈmæntɪk kənˈvɛnʃənz/ | quy ước đặt tên thuộc tính | "We follow the OpenTelemetry GenAI semantic conventions." |
| content capture | /ˈkɒntɛnt ˈkæptʃər/ | ghi lại nội dung prompt | "Content capture is off by default and sampled when enabled." |
| redaction | /rɪˈdækʃən/ | che dữ liệu nhạy cảm | "PII redaction runs before anything is stored." |
| finish reason | /ˈfɪnɪʃ ˈriːzən/ | lý do model dừng sinh | "A spike in the `length` finish reason means answers are being truncated." |
| prompt version | /prɒmpt ˈvɜːʃən/ | phiên bản prompt | "Every metric is tagged with the prompt version so we can compare releases." |
