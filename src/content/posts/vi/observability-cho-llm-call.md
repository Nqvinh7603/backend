---
title: "Observability cho LLM call: trace, token, chi phí và chất lượng"
description: "Request nào đốt 40.000 token, bản prompt nào làm câu trả lời tệ đi: đo LLM call như một dependency đắt và thất thường, theo OpenTelemetry GenAI semantic conventions, gắn feature và phiên bản prompt, không lộ nội dung người dùng."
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
```mermaid
flowchart LR
  H["HTTP span"] --> R["retrieval span"]
  H --> C["chat span<br/>model, token vào/ra"]
  C --> T["execute_tool span"]
  C --> M["metric: token, thời gian<br/>theo feature + prompt"]
```

- LLM call là dependency tính tiền theo token: cùng endpoint, request này 800 token, request kia 40.000.
- Mỗi call cần đủ: model, token vào/ra, thời gian, `finish_reason`, feature, phiên bản prompt.
- Metric chỉ mang nhãn có ít giá trị khác nhau (low cardinality: model, feature, prompt); id hội thoại, user để ở trace.
- Nội dung prompt và câu trả lời mặc định **không** ghi; bật thì lọc PII và lấy mẫu.
- Lưu token, tính tiền lúc xem dashboard từ bảng giá; giá đổi không phải sửa code.

**Đọc tiếp nếu:** hoá đơn LLM tháng này tăng mà không ai chỉ ra được endpoint nào.
:::

::::sheet
### Đo gì cho mỗi LLM call
| Trường | Ví dụ |
| --- | --- |
| model yêu cầu / model trả về | `gpt-4.1-mini` / `gpt-4.1-mini-2025-04-14` |
| token vào, ra, đọc từ cache | 3.200 / 450 / 2.800 |
| thời gian, thời gian tới token đầu | 4,2 s / 0,6 s |
| `finish_reason` | `stop`, `length`, `tool_calls` |
| feature, phiên bản prompt | `support-reply`, `v7` |

### OpenTelemetry GenAI
Span tên `{gen_ai.operation.name} {gen_ai.request.model}`, kind `CLIENT`. Thuộc tính: `gen_ai.provider.name`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`. Trạng thái: **Development**, tên còn đổi.

### Nội dung
`gen_ai.input.messages`, `gen_ai.output.messages` là opt-in. Spring AI: `log-prompt`, `log-completion` mặc định `false`.

### Ghi nhớ
- Nhãn metric có ít giá trị khác nhau; id để ở trace.
- Lưu token, tính tiền từ bảng giá.
- Theo dõi tỉ lệ `finish_reason = length`.
### Điểm phỏng vấn
- Request nào tốn tiền nhất? → Trace có token theo span, nhóm theo feature.
- Prompt mới tệ hơn? → So metric chất lượng theo `prompt_version`.
- Ghi prompt vào log được không? → Mặc định không; lọc PII, lấy mẫu, hạn lưu.
### Lỗi thường gặp
- Gắn `user_id` vào nhãn metric.
- Bật ghi toàn bộ prompt ở production.
- Chỉ đo thời gian, không đo token.
::::

## 1. Vấn đề

Hoá đơn LLM tăng từ 1.200 USD lên 9.800 USD trong một tháng. Log chỉ có `POST /support/reply 200 4.2s`. Ba ngày sau mới tìm ra: prompt `v7` nhét cả lịch sử hội thoại vào mỗi lượt, một phiên 30 lượt gửi 40.000 token.

## 2. Ý chính

Chi phí và chất lượng của LLM call thay đổi theo **từng request**, không theo endpoint. Một request thành nhiều call (tìm tài liệu, vài lượt chat, gọi tool), mỗi lượt gửi lại toàn bộ ngữ cảnh. Coi nó như một API ngoài đắt và thất thường, thêm hai chiều mới: **token** và **phiên bản prompt**.

| Câu hỏi | Cần tín hiệu gì | Ở đâu |
| --- | --- | --- |
| Feature nào tốn tiền nhất? | token theo model, feature | metric |
| Request này vì sao 40.000 token? | token từng span, số lượt chat | trace |
| Prompt `v7` tệ hơn `v6`? | điểm chất lượng theo phiên bản | metric + đánh giá offline |

### 2.1 Tín hiệu nào đi đâu?

Thứ có ít giá trị khác nhau và cần cộng gộp vào **metric**; thứ riêng từng request vào **trace**; nội dung chỉ khi thật cần.

| Tín hiệu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Metric nhãn `model`, `feature`, `prompt_version`, `token_type` | dashboard chi phí, cảnh báo | nhãn là `user_id`, `conversation_id`: bùng số chuỗi thời gian |
| Span theo **OpenTelemetry GenAI conventions** (`gen_ai.*`) | tìm vì sao một request chậm hay đắt | cần tổng chi phí tháng |
| Ghi nội dung prompt/câu trả lời | đánh giá chất lượng trên mẫu đã lọc PII | mặc định ở production |

Tính tiền: lưu **số token**, nhân bảng giá trên dashboard. Giá đổi vài lần một năm; tiền tính sẵn trong code sẽ sai lặng lẽ.

## 3. Trong Java

Spring AI tự phát observation qua Micrometer (thời gian, token, tool, vector store). Bạn chỉ thêm hai nhãn nghiệp vụ:

```java
class LlmUsageAdvisor implements CallAdvisor {
    private final MeterRegistry meters;
    LlmUsageAdvisor(MeterRegistry meters) { this.meters = meters; }
    public String getName() { return "llm-usage"; }
    public int getOrder() { return 0; }          // bọc ngoài: usage cộng dồn cả vòng tool
    public ChatClientResponse adviseCall(ChatClientRequest req, CallAdvisorChain chain) {
        ChatClientResponse res = chain.nextCall(req);
        Usage u = res.chatResponse().getMetadata().getUsage();
        Tags tags = Tags.of(
            "feature", String.valueOf(req.context().getOrDefault("feature", "unknown")),
            "prompt_version", String.valueOf(req.context().getOrDefault("prompt_version", "unknown")),
            "model", res.chatResponse().getMetadata().getModel());
        meters.counter("llm.tokens", tags.and("type", "input")).increment(u.getPromptTokens());
        meters.counter("llm.tokens", tags.and("type", "output")).increment(u.getCompletionTokens());
        return res;
    }
}
// Gọi: .advisors(a -> a.param("feature", "support-reply").param("prompt_version", "v7"))
```

Ngôn ngữ khác: Python và Node có thư viện instrumentation OpenTelemetry cho SDK của OpenAI, Anthropic; Go tự ghi `gen_ai.*` lên span.

::::deep[Conventions, nội dung và dashboard nên có]
- **GenAI conventions** vẫn ở trạng thái Development; tên đã đổi vài lần (`gen_ai.system` thành `gen_ai.provider.name`). Kiểm tên thật ở `/actuator/prometheus` trước khi vẽ dashboard.
- **Model trả về** (`gen_ai.response.model`) có thể khác model yêu cầu: alias `-latest` trỏ sang bản mới. Nhóm chất lượng theo model trả về.
- **Nội dung**: Spring AI mặc định tắt `log-prompt`, `log-completion`, `include-content` của tool. Khi cần: kho riêng (bảng `llm_sample`), lọc PII, lấy mẫu 1–5%, hạn lưu 14–30 ngày, lưu `response.id` và `prompt_version` để nối với trace.
- **Dashboard**: token vào/ra theo feature × model quy ra tiền; p95 token vào mỗi request (ngữ cảnh phình); tỉ lệ `finish_reason = length` (bị cắt vì `max_tokens`); số lượt chat mỗi request (agent lặp tool); lỗi 429/5xx theo provider; điểm chất lượng theo `prompt_version`.
- **Cảnh báo theo ngân sách ngày** ("feature X vượt 150% trung bình 7 ngày") bắt lỗi nhanh hơn hoá đơn cuối tháng.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết advisor đo token, PromQL và dashboard, bộ lọc PII cho mẫu nội dung.

**Tự kiểm:**

- [ ] Không có `user_id`, `conversation_id`, câu hỏi hay URL đầy đủ trong nhãn metric.
- [ ] Nội dung prompt và câu trả lời tắt mặc định; chỗ bật có lọc PII, lấy mẫu, hạn lưu.
- [ ] Mỗi call có `feature` và `prompt_version`; usage cộng đủ mọi lượt tool.
- [ ] Chi phí tính từ token và bảng giá, không hard-code trong service.

## 5. Bài tập

### Bài 1: Duyệt advisor "đo chi phí từng người dùng"

Sau một tuần, Prometheus dùng 14 GB RAM. Tìm lỗi và sửa.

```java
meters.counter("llm.tokens",
    "user", req.context().get("userId").toString(),
    "question", userText.substring(0, Math.min(80, userText.length())),
    "model", model).increment(u.getTotalTokens());
```

::::deep[Lời giải Bài 1]
- `user` và `question` là nhãn không giới hạn số giá trị: 50.000 người dùng × hàng triệu câu hỏi là hàng triệu chuỗi thời gian.
- Câu hỏi của khách nằm trong hệ metric, nơi không lọc PII, không hạn lưu.
- `getTotalTokens()` sai khi tính tiền vì giá vào và ra khác nhau. `get("userId").toString()` ném NPE khi thiếu.
- Sửa: nhãn chỉ `feature`, `prompt_version`, `model`, `type`. Chi phí theo người dùng cộng dồn vào bảng `llm_usage(user_id, day, input_tokens, output_tokens)`, hoặc lấy từ trace.
::::

### Bài 2: Đọc dashboard sau deploy

Chiều thứ Năm: token ra p95 từ 420 lên 1.024, tỉ lệ `finish_reason = length` từ 0,5% lên 38%, thời gian p95 từ 4 s lên 11 s. `prompt_version` đổi từ `v12` sang `v13`. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- Token ra chạm đúng 1.024 và 38% câu bị cắt: bị chặn bởi `max_tokens = 1024`. Prompt `v13` khiến model viết dài hơn nhiều (có thể bỏ câu "trả lời tối đa 5 câu"). Thời gian sinh tỉ lệ với token ra.
- **15 phút:** chuyển cờ `prompt_version` về `v12` (prompt bật tắt bằng cấu hình, không cần deploy).
- **Sửa gốc:** diff hai bản prompt, chạy lại bộ test vàng có kiểm độ dài và tỉ lệ `length`; cảnh báo khi tỉ lệ `length` vượt 5%.
::::

## Tóm tắt

- Đo từng LLM call: model, token vào/ra, thời gian, `finish_reason`, feature, prompt.
- Metric chỉ mang nhãn có ít giá trị khác nhau; id người dùng, hội thoại để ở trace.
- Nội dung tắt mặc định; bật thì kho riêng, lọc PII, lấy mẫu.
- Lưu token, tính tiền từ bảng giá trên dashboard.
- Cảnh báo theo ngân sách ngày, không chờ hoá đơn.

Đọc thêm: [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry).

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
