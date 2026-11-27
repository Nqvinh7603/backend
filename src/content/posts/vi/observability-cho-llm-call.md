---
title: "Observability cho LLM call: trace, token, chi phí và chất lượng"
description: "Request nào đốt 40.000 token, bản prompt nào làm câu trả lời tệ đi: đo LLM call như một dependency đắt và thất thường, theo OpenTelemetry GenAI semantic conventions, gắn feature và phiên bản prompt, không lộ nội dung người dùng."
date: 2026-11-27
area: devops-tooling
level: senior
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
- Metric chỉ mang nhãn ít giá trị (model, feature, prompt); id hội thoại, user để ở trace.
- Nội dung prompt và câu trả lời mặc định **không** ghi; bật thì lọc PII và lấy mẫu.
- Lưu token, tính tiền lúc xem dashboard từ bảng giá; giá đổi không phải sửa code.

**Đọc tiếp nếu:** hoá đơn LLM tháng này tăng mà không ai chỉ ra được endpoint nào, hoặc bạn vừa đổi prompt và không biết câu trả lời tốt hơn hay tệ đi.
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
- Nhãn metric ít giá trị; id để ở trace.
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

## 1. Vấn đề thật

Hoá đơn LLM tăng từ 1.200 USD lên 9.800 USD trong một tháng. Log chỉ có `POST /support/reply 200 4.2s`. Phải mất ba ngày mới tìm ra: bản prompt `v7` nhét cả lịch sử hội thoại vào mỗi lượt, một phiên 30 lượt gửi 40.000 token.

## 2. Vì sao log thường không đủ

**Ý chính:** chi phí và chất lượng của LLM call thay đổi theo **từng request**, không theo endpoint. Phải đo ở mức từng call, gắn với thứ làm nó thay đổi.

```mermaid
sequenceDiagram
  participant U as Client
  participant S as Service
  participant V as pgvector
  participant L as LLM API
  U->>S: POST /support/reply
  S->>V: retrieval (5 đoạn, 2.400 token)
  S->>L: chat (vào 3.200, ra 450)
  L-->>S: tool_calls: getOrder
  S->>S: execute_tool getOrder
  S->>L: chat (vào 3.900, ra 380)
  L-->>S: stop
  S-->>U: 200, 4,2 s
```

Một request người dùng thành nhiều call: tìm tài liệu, một hay nhiều lượt chat, gọi tool. Mỗi lượt gửi lại toàn bộ ngữ cảnh, nên token tăng theo số lượt. Đây là bài toán của mọi dependency trả tiền theo lượng dùng, ở Go hay Node cũng vậy:

| Câu hỏi | Cần tín hiệu gì | Ở đâu |
| --- | --- | --- |
| Feature nào tốn tiền nhất? | token theo model, feature | metric |
| Request này vì sao 40.000 token? | token từng span, số lượt chat | trace |
| Prompt `v7` tệ hơn `v6`? | điểm chất lượng theo phiên bản | metric + đánh giá offline |
| Model trả lời gì cho khách này? | nội dung, có lọc PII | log lấy mẫu, hạn lưu ngắn |

## 3. Mô hình tư duy

**Ý chính:** coi LLM call như gọi một API bên ngoài đắt và thất thường; áp ba trụ cột quen thuộc, thêm hai chiều mới là **token** và **phiên bản prompt**.

Quy tắc chia tín hiệu: thứ có ít giá trị và cần cộng gộp thì vào metric; thứ riêng từng request vào trace; nội dung thì chỉ khi thật cần.

| Tín hiệu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Metric có nhãn `model`, `feature`, `prompt_version`, `token_type` | dashboard chi phí, cảnh báo, so phiên bản | nhãn là `user_id`, `conversation_id` (bùng số chuỗi thời gian) |
| Span theo GenAI conventions | lần một request chậm hay đắt | cần tổng chi phí tháng |
| Ghi nội dung prompt/câu trả lời | debug có đồng ý, đánh giá chất lượng trên mẫu | mặc định ở production, dữ liệu chưa lọc PII |
| Phản hồi người dùng (thích/không) gắn `response.id` | đo chất lượng thật | thay hoàn toàn cho đánh giá offline |

Tính tiền: lưu số token, nhân với bảng giá ngay trên dashboard. Giá model đổi vài lần một năm; tiền tính sẵn trong code sẽ sai lặng lẽ.

## 4. Trong Java

**Ý chính:** Spring AI tự phát observation qua Micrometer; bạn chỉ thêm hai nhãn nghiệp vụ là feature và phiên bản prompt.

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

Ngôn ngữ khác: Python và Node có thư viện instrumentation OpenTelemetry cho SDK của OpenAI, Anthropic; Go thì tự ghi thuộc tính `gen_ai.*` lên span. Đã kiểm với tài liệu Spring AI 2.1 và repo semantic-conventions-genai.

::::deep[Spring AI phát gì sẵn, và các thuộc tính OpenTelemetry GenAI]
Spring AI ghi observation qua Micrometer, theo OpenTelemetry GenAI semantic conventions:

| Observation / metric | Prometheus | Ghi chú |
| --- | --- | --- |
| `spring.ai.chat.client` | `gen_ai_chat_client_operation_seconds_*` | mỗi lần gọi `ChatClient` |
| `gen_ai.client.operation` | `gen_ai_client_operation_seconds_*` | mỗi call tới model (chat, embedding) |
| `gen_ai.client.token.usage` | `gen_ai_client_token_usage_total{gen_ai_token_type=input\|output\|total}` | token |
| `db.vector.client.operation` | `db_vector_client_operation_seconds_*` | vector store `query`, `add`, `delete` |
| `spring.ai.tool` | | mỗi lần chạy tool, `gen_ai.operation.name=execute_tool` |

Thuộc tính span inference theo bản Development mới nhất (repo `open-telemetry/semantic-conventions-genai`):

| Mức | Thuộc tính |
| --- | --- |
| Bắt buộc | `gen_ai.operation.name` (`chat`, `embeddings`, `execute_tool`, `invoke_agent`, `retrieval`…), `gen_ai.provider.name` |
| Bắt buộc có điều kiện | `gen_ai.request.model`, `error.type`, `gen_ai.conversation.id` (khi có sẵn) |
| Khuyến nghị | `gen_ai.response.model`, `gen_ai.response.id`, `gen_ai.response.finish_reasons`, `gen_ai.request.temperature`, `gen_ai.request.max_tokens`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read.input_tokens`, `gen_ai.usage.cache_write.input_tokens` |
| Opt-in (dữ liệu nhạy cảm) | `gen_ai.input.messages`, `gen_ai.output.messages`, `gen_ai.system_instructions`, `gen_ai.tool.definitions` |

- Conventions vẫn ở trạng thái **Development**. Tên đã đổi vài lần: `gen_ai.system` thành `gen_ai.provider.name`, `gen_ai.usage.prompt_tokens` thành `gen_ai.usage.input_tokens`; metric token trong bản mới tách thành `gen_ai.client.inference.usage.*`. Observation của Spring AI 2.1 vẫn dùng khoá `gen_ai.system`. Dashboard nên truy vấn theo tên mà thư viện bạn dùng thật sự phát ra, và ghim phiên bản.
- Biến môi trường `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT` của các instrumentation OTel nhận `NO_CONTENT` (mặc định), `SPAN_ONLY`, `EVENT_ONLY`, `SPAN_AND_EVENT`.
- Model trả về (`gen_ai.response.model`) có thể khác model yêu cầu: alias `-latest` trỏ sang bản mới mà bạn không đổi gì. Nhóm chất lượng theo model trả về.
::::

::::deep[Nội dung prompt: khi nào ghi và ghi thế nào]
Spring AI mặc định tắt mọi thứ có nội dung, và tài liệu cảnh báo rủi ro lộ dữ liệu khi bật:

```yaml
spring:
  ai:
    chat:
      observations:
        log-prompt: false
        log-completion: false
    chat.client:
      observations:
        log-prompt: false
        log-completion: false
    vectorstore:
      observations:
        log-query-response: false
    tools:
      observations:
        include-content: false   # tham số và kết quả tool
```

Khi cần nội dung để đánh giá chất lượng:

- Ghi vào một kho riêng (bảng `llm_sample`), không vào log chung mà cả team đọc được.
- Lọc PII trước khi ghi (số điện thoại, email, số thẻ), lấy mẫu 1–5%, hạn lưu 14–30 ngày.
- Lưu `gen_ai.response.id` và `prompt_version` để nối mẫu với trace và với phản hồi người dùng.
- Lưu template prompt theo phiên bản trong Git; mẫu chỉ cần lưu biến điền vào, không cần cả prompt.
::::

::::deep[Dashboard và cảnh báo nên có]
| Biểu đồ / cảnh báo | Vì sao |
| --- | --- |
| Token vào/ra theo feature × model, quy ra tiền | phát hiện feature đốt tiền |
| p50/p95 token vào mỗi request | ngữ cảnh phình (lịch sử, RAG lấy quá nhiều) |
| Tỉ lệ `finish_reason = length` | câu trả lời bị cắt vì `max_tokens` |
| Tỉ lệ cache đọc / token vào | prompt caching còn hiệu quả không |
| Số lượt chat mỗi request | agent lặp tool không dừng |
| Tỉ lệ lỗi 429/5xx theo provider | quota, cần fallback |
| Thời gian tới token đầu (streaming) | trải nghiệm người dùng |
| Tỉ lệ "không có thông tin", điểm đánh giá theo `prompt_version` | chất lượng sau mỗi lần đổi prompt |

Cảnh báo chi phí theo ngân sách ngày ("feature X vượt 150% trung bình 7 ngày") bắt được lỗi nhanh hơn hoá đơn cuối tháng. Liên kết trace với log qua `traceId` như ở [Distributed tracing](/posts/distributed-tracing-opentelemetry).
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code instrumentation và dashboard nhanh; bạn phải tự giữ ba thứ: số giá trị của nhãn, dữ liệu nhạy cảm, và tên thuộc tính khớp thứ thư viện thật sự phát.

**Giao cho AI:** viết advisor hoặc interceptor đo token, sinh truy vấn PromQL và dashboard, viết bộ lọc PII cho mẫu nội dung.

**Tự kiểm trong code AI viết:**

- [ ] Không có `user_id`, `conversation_id`, câu hỏi hay URL đầy đủ trong nhãn metric.
- [ ] Nội dung prompt và câu trả lời tắt mặc định; chỗ bật có lọc PII, lấy mẫu và hạn lưu.
- [ ] Mỗi call có `feature` và `prompt_version`.
- [ ] Usage được đo ở ngoài vòng gọi tool, hoặc cộng đủ mọi lượt.
- [ ] Tên metric trong dashboard khớp tên thư viện phát ra (kiểm `/actuator/prometheus`).
- [ ] Chi phí tính từ token và bảng giá, không hard-code trong service.
- [ ] Nhãn null không làm `Tags.of` ném exception.

**Prompt mẫu:**

```text
Service Spring Boot gọi LLM qua Spring AI ChatClient, có RAG và tool.
1. Liệt kê mọi metric và span Spring AI đang phát (tên Prometheus thật).
2. Đề xuất nhãn cho metric token; với mỗi nhãn, ước số giá trị tối đa.
3. Viết PromQL: tiền theo feature mỗi ngày, từ bảng giá tôi đưa dưới đây.
4. Chỉ ra mọi chỗ có thể ghi nội dung người dùng ra log hay trace.
Không bật ghi nội dung.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm lỗi nhãn metric, chọn nơi lưu nội dung, đọc dashboard chi phí.

### Bài 1: Duyệt advisor AI viết

AI viết advisor dưới đây, mô tả "đo chi phí chi tiết từng người dùng". Sau một tuần, Prometheus dùng 14 GB RAM. Tìm lỗi và sửa.

```java
meters.counter("llm.tokens",
    "user", req.context().get("userId").toString(),
    "question", userText.substring(0, Math.min(80, userText.length())),
    "model", model).increment(u.getTotalTokens());
```

::::deep[Lời giải Bài 1]
`user` và `question` là nhãn có số giá trị không giới hạn: 50.000 người dùng × hàng triệu câu hỏi khác nhau tạo hàng triệu chuỗi thời gian. Còn một lỗi: câu hỏi của người dùng nằm trong hệ thống metric, nơi không có lọc PII hay hạn lưu.

Sửa: nhãn chỉ gồm `feature`, `prompt_version`, `model`, `type`. Chi phí theo người dùng đưa vào bảng `llm_usage(user_id, day, input_tokens, output_tokens)` cộng dồn, hoặc lấy từ trace. `getTotalTokens()` cũng sai khi tính tiền vì giá token vào và ra khác nhau; đo riêng hai loại.
::::

### Bài 2: Chọn nơi lưu nội dung để đánh giá

Team muốn chấm chất lượng câu trả lời hằng tuần. AI đề xuất (A) bật `log-prompt` và `log-completion`, đẩy hết vào ELK; hoặc (B) advisor ghi 2% mẫu đã lọc PII vào bảng `llm_sample`, hạn 30 ngày. Chọn và nêu điều kiện đổi ý.

::::deep[Lời giải Bài 2]
Chọn **B**. A đưa toàn bộ nội dung khách vào nơi cả team và mọi dashboard đọc được, với hạn lưu của log (thường 30–90 ngày) và không lọc PII. B đủ cho đánh giá: 2% của 100.000 call/ngày là 2.000 mẫu, dư cho chấm hằng tuần.

Đổi ý khi: có yêu cầu kiểm toán phải lưu mọi câu trả lời (vẫn kho riêng, mã hoá, phân quyền), hoặc lưu lượng quá nhỏ để lấy mẫu (lấy 100%, vẫn lọc PII).
::::

### Bài 3: Đọc dashboard

Sau deploy chiều thứ Năm: token vào p95 mỗi request từ 3.100 lên 3.300, token ra p95 từ 420 lên 1.024. Tỉ lệ `finish_reason = length` từ 0,5% lên 38%, thời gian p95 từ 4 s lên 11 s. `prompt_version` đổi từ `v12` sang `v13`. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 3]
Token ra chạm đúng 1.024 và 38% câu bị cắt: câu trả lời bị chặn bởi `max_tokens = 1024`. Prompt `v13` khiến model viết dài hơn nhiều (có thể bỏ câu "trả lời tối đa 5 câu"). Thời gian tăng vì thời gian sinh tỉ lệ với token ra.

15 phút: chuyển cờ `prompt_version` về `v12` (prompt nên bật tắt bằng cấu hình, không cần deploy). Sửa gốc: diff hai bản prompt, chạy lại bộ test vàng ([Đánh giá output LLM](/posts/danh-gia-output-llm)) có kiểm độ dài và tỉ lệ `length`, thêm cảnh báo khi tỉ lệ này vượt 2%.
::::

## Ghi nhớ

- [ ] Kể được các trường cần đo cho một LLM call và lý do.
- [ ] Chia đúng tín hiệu vào metric, trace và kho mẫu nội dung.
- [ ] Đọc được thuộc tính `gen_ai.*` trên một span và biết conventions còn ở Development.
- [ ] Thêm nhãn `feature`, `prompt_version` cho observation của Spring AI.
- [ ] Tính chi phí từ token và bảng giá; cảnh báo theo ngân sách ngày.
- [ ] Duyệt code đo LLM do AI viết theo checklist mục 5: nhãn, PII, tên metric.

## Tham khảo

- [OpenTelemetry GenAI semantic conventions](https://github.com/open-telemetry/semantic-conventions-genai) (trang trên opentelemetry.io đã chuyển về repo này)
- [Spring AI: Observability](https://docs.spring.io/spring-ai/reference/observability/index.html), [Spring AI: Usage](https://docs.spring.io/spring-ai/reference/api/usage-handling.html), [Spring AI: Advisors](https://docs.spring.io/spring-ai/reference/api/advisors.html)

Bài liên quan: [Distributed tracing với OpenTelemetry](/posts/distributed-tracing-opentelemetry), [Logging tập trung và structured log](/posts/logging-tap-trung-elk-va-structured-log), [Spring Boot Actuator và giám sát production](/posts/spring-boot-actuator-va-giam-sat-production).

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
