---
title: "Chi phí và độ trễ của LLM API: token, cache prompt, batch và chọn model"
description: "Chatbot gửi kèm 30 trang chính sách trong mỗi câu hỏi, riêng tiền đọc đã 2.000 USD một ngày. Bài đi từng bước: cache prompt, bắt model viết ngắn, chạy batch, rồi mới đổi model, bước nào cũng tính ra tiền."
date: 2026-11-27
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [llm, token, prompt-caching, batch-api, latency, cost]
coverIcon: "lucide:coins"
---

> Cụm bài **Backend thời AI**: [1. Gọi LLM từ backend](/posts/goi-llm-tu-backend) · **2. Chi phí và độ trễ LLM API** · [3. Prompt injection và bảo mật ứng dụng LLM](/posts/prompt-injection-va-bao-mat-ung-dung-llm) · [4. Duyệt code AI viết](/posts/duyet-code-ai-viet) · [5. RAG với pgvector](/posts/rag-postgresql-pgvector) · [6. Tìm kiếm lai](/posts/tim-kiem-lai-full-text-vector-rerank) · [7. Observability cho LLM call](/posts/observability-cho-llm-call) · [8. Đánh giá output LLM](/posts/danh-gia-output-llm) · [9. Gọi tool và agent](/posts/goi-tool-va-agent-trong-backend) · [10. Codebase thân thiện với AI agent](/posts/codebase-than-thien-voi-ai-agent)

:::summary
Tiền và thời gian của LLM API đi theo số token, nên hai chatbot cùng số câu hỏi có thể chênh nhau hàng chục lần. Prompt dài và lặp lại thì bật cache trước, vì đó là chỗ giảm nhiều nhất mà câu trả lời không đổi. Muốn nhanh hơn thì bắt model viết ngắn lại. Đổi sang model rẻ để sau cùng, khi đã có cách đo chất lượng.
:::

::::sheet
### Cách tính chi phí và độ trễ của LLM API
- Chi phí = token vào × giá vào + token ra × giá ra
- Độ trễ ≈ thời gian tới token đầu + số token ra × thời gian mỗi token
- Tính cho cả tác vụ, gồm retry và các vòng gọi tool

### Năm cách giảm chi phí và độ trễ
- **Prompt caching** giảm giá phần đầu prompt lặp lại
- **Batch API** giảm 50%, trả kết quả trong 24 giờ
- Model nhỏ rẻ hơn nhiều nhưng phải đo chất lượng
- Yêu cầu trả lời ngắn để giảm token ra
- Gửi ít đoạn RAG và tóm tắt lịch sử để giảm token vào

### Điểm phỏng vấn
- Vì sao cache không trúng? → Phần đầu prompt bị đổi, do giờ, mã request hoặc thứ tự tool.
- Giảm p99 bằng cách nào? → Yêu cầu model trả lời ngắn hơn.
::::

Chatbot hỗ trợ của một cửa hàng gửi kèm 30 trang chính sách trong mỗi câu hỏi, khoảng 20.000 token, mỗi ngày 50.000 câu. Với Claude Sonnet 5.6 theo giá tháng 12/2026 (1 triệu token vào 2 USD, ra 10 USD), 1 tỉ token vào tốn 2.000 USD mỗi ngày, còn câu trả lời trung bình 400 token thêm 200 USD. Hơn chín phần mười số tiền trả cho việc đọc lại đúng 30 trang đó, mà p99 vẫn là 9 giây.

## Giảm tiền token vào bằng prompt caching

**Đặt phần cố định lên đầu prompt để provider dùng lại kết quả đã tính. Phần đọc từ cache rẻ hơn hẳn và chữ đầu tiên ra sớm hơn.**

```mermaid
flowchart LR
  S["Phần cố định: system prompt, tool, tài liệu"] --> M["Model"]
  Q["Phần đổi: câu hỏi"] --> M
  M --> O["Token ra: đắt nhất, chậm nhất"]
  S -. "cache prompt" .-> M
```

Với Sonnet 5.6, đọc cache giá 0,10 USD cho 1 triệu token, nên 1 tỉ token ở trên còn khoảng 100 USD một ngày. Đổi lại, lần ghi cache đắt hơn giá thường 25%, và cache chỉ sống 5 phút kể từ lần dùng gần nhất.

- Khách hỏi liên tục: gần như chỉ trả tiền đọc.
- Mỗi giờ vài câu: cache thường hết hạn trước khi được đọc lại, bật lên còn tốn thêm.

Cache chỉ trúng khi phần đầu giống từng byte. Ngày giờ hay tên khách nằm trên đầu là mất cache. Tool đăng ký theo thứ tự khác cũng vậy, vì Claude xếp tool trước cả system prompt.

Với Claude, cache không tự bật. Trong Spring AI:

1. Đặt `spring.ai.anthropic.chat.cache-options.strategy=SYSTEM_ONLY`, vì mặc định là `NONE`.
2. Prompt phải đủ dài. Dưới 512 token (các model Claude hiện hành) thì bị bỏ qua mà không báo lỗi.
3. Xem `getCacheReadInputTokens()` trong `usage` có khác 0 không.

## Giảm độ trễ p99 bằng câu trả lời ngắn hơn

**Token ra sinh lần lượt từng cái và đắt gấp năm token vào, nên muốn giảm p99 thì yêu cầu model viết ngắn.**

| Cách | Tác dụng |
| --- | --- |
| Ghi trong prompt "tối đa 5 câu", hoặc trả JSON theo schema | Giảm cả thời gian chờ và tiền |
| Hạ `effort` cho việc dễ | Bớt phần suy nghĩ, cũng tính tiền như token ra |
| Stream từng chữ | Tổng thời gian vẫn vậy, người dùng được đọc sớm |
| `max_tokens` | Câu trả lời bị cắt ngang khi chạm ngưỡng, vì model không biết ngưỡng đó |

## Giảm chi phí bằng Batch API và model rẻ hơn

**Việc không ai ngồi chờ thì gửi qua Batch API để giảm nửa giá. Đổi sang model rẻ hơn để sau cùng, vì có thể giảm chất lượng.**

- Batch API: hợp với phân loại 200.000 ticket cũ hay tóm tắt cuối ngày. Kết quả về trong vòng 24 giờ.
- Claude Haiku 5.5: giá bằng một phần hai mươi Sonnet 5.6, miễn là prompt không quá 100.000 token. Thường đủ cho phân loại và trích thông tin.

Trước khi đổi model, hãy có một [tập câu hỏi để chấm](https://steelreed.com/posts/danh-gia-output-llm/).

## Giới hạn và đo số token theo từng người dùng

**Đặt hạn mức token cho từng người dùng, vì một người chạy script cả đêm là đủ làm chi phí vượt xa dự tính.**

```java
String answer(String userId, String question) {
    String key = "llm:tokens:" + userId + ":" + LocalDate.now(ZoneOffset.UTC);
    long used = Optional.ofNullable(redis.opsForValue().get(key)).map(Long::parseLong).orElse(0L);
    if (used > DAILY_TOKEN_LIMIT) throw new TooManyRequestsException("Hết hạn mức hôm nay");

    ChatResponse res = chat.prompt()
            .system(POLICY_PROMPT)          // phần cố định, luôn đứng đầu: cache trúng được
            .user(question)                 // phần đổi, đứng sau
            .call().chatResponse();

    Usage usage = res.getMetadata().getUsage();
    String model = res.getMetadata().getModel();
    meter.counter("llm.tokens", "model", model, "type", "input").increment(usage.getPromptTokens());
    meter.counter("llm.tokens", "model", model, "type", "output").increment(usage.getCompletionTokens());

    redis.opsForValue().increment(key, usage.getTotalTokens());
    redis.expire(key, Duration.ofDays(2));
    return res.getResult().getOutput().getText();
}
```

- Hạn mức kiểm trước, cộng sau, nên vài request chạy cùng lúc có thể vượt một chút. Với hạn mức ngày thì chấp nhận được.
- Với Claude, `getPromptTokens()` đã gồm cả token đọc từ cache. Muốn quy ra tiền thì đếm riêng phần này, vì với Sonnet 5.6 giá hai loại lệch nhau hai mươi lần.

## Bài tập

### Bài 1: Sửa lỗi prompt caching đã bật mà cache không trúng

AI mở PR ghi "đã bật prompt caching, chi phí sẽ giảm 90%". Sau một ngày, token đọc từ cache vẫn bằng 0. Tìm lỗi và sửa.

```java
String system = "Hôm nay là " + LocalDateTime.now() + ".\n" + POLICY_DOC;
chat.prompt().system(system).user(question).call().content();
```

::::deep[Lời giải Bài 1]
`LocalDateTime.now()` đứng đầu system prompt, lần gọi nào cũng ra một chuỗi khác, nên cache không bao giờ trúng. Tệ hơn, mỗi request còn có thể trả giá ghi cache.

Đưa `POLICY_DOC` lên đầu, ngày xuống cuối hoặc vào tin nhắn của user, và chỉ ghi ngày thôi, bỏ giờ. Để chắc là đã sửa đúng, gửi hai request liên tiếp rồi kiểm token đọc từ cache của request thứ hai lớn hơn 0. Trên production thì đặt cảnh báo khi tỉ lệ đọc cache tụt.
::::

### Bài 2: Tìm nguyên nhân hoá đơn LLM tăng gấp ba sau deploy

Số request không đổi, hoá đơn tuần này gấp 3 tuần trước. Dashboard cho thấy token vào mỗi request từ 6.000 lên 19.000, tỉ lệ đọc cache từ 70% xuống 2%, bắt đầu từ bản deploy thứ Ba. Chuyện gì đã xảy ra, 15 phút đầu làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Bản thứ Ba làm hai việc cùng lúc. Prompt dài ra, có thể do gửi cả lịch sử hội thoại hoặc nhiều đoạn tài liệu hơn. Phần đầu prompt cũng thay đổi liên tục, có thể do tên người dùng được chèn lên đầu, hoặc thứ tự tool đổi sau mỗi lần khởi động.

Trong 15 phút đầu, so prompt thật của hai bản, rồi rollback hoặc tắt bằng feature flag.

Sửa gốc: phần riêng của từng người đặt sau phần cố định, tool sắp theo tên, lịch sử dài thì cắt hoặc tóm tắt. Thêm cảnh báo khi tỉ lệ đọc cache tụt hoặc token vào trung bình tăng quá 30%, để lần sau biết trong ngày chứ không chờ tới cuối tuần.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu trong phỏng vấn |
| --- | --- | --- | --- |
| token | /ˈtoʊkən/ | đơn vị văn bản model đọc và tính tiền | "We budget tokens per task the same way we budget latency." |
| prompt caching | /prɒmpt ˈkæʃɪŋ/ | cache phần đầu prompt ở phía provider | "Prompt caching only hits if the prefix is byte-for-byte identical." |
| prefix | /ˈpriːfɪks/ | phần đầu | "A timestamp at the top of the system prompt breaks the cached prefix." |
| time to first token | /taɪm tə fɜːrst ˈtoʊkən/ | thời gian tới token đầu tiên | "Streaming doesn't cut total latency, but it cuts time to first token." |
| batch | /bætʃ/ | gửi hàng loạt, xử lý không đồng bộ | "The nightly classification runs through the batch API at about half the price." |
| model routing | /ˈmɒdəl ˈruːtɪŋ/ | định tuyến request tới model phù hợp | "Model routing only pays off if we measure cost per completed task." |
| cost per task | /kɒst pər tæsk/ | chi phí mỗi tác vụ hoàn thành | "A cheaper model that needs three retries isn't cheaper per task." |
