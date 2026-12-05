---
title: "Chi phí và độ trễ của LLM API: token, cache prompt, batch và chọn model"
description: "Hoá đơn và p99 của LLM API tăng theo token, không theo số request. Cách ước lượng chi phí mỗi tác vụ, giữ prefix ổn định để cache prompt trúng, dùng batch cho việc không gấp, chọn model nhỏ hơn có đo chất lượng và đặt ngân sách token theo người dùng."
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
```mermaid
flowchart LR
  S["Phần cố định: system prompt, tool, tài liệu"] --> M["Model"]
  Q["Phần đổi: câu hỏi"] --> M
  M --> O["Token ra: đắt nhất, chậm nhất"]
  S -. "cache prompt" .-> M
```

- Tiền và thời gian tính theo token: token vào × giá vào + token ra × giá ra; token ra đắt và chậm hơn nhiều.
- Đo chi phí trên mỗi tác vụ hoàn thành, không trên mỗi request; retry và vòng tool đều cộng vào.
- Cache prompt chỉ trúng khi phần đầu prompt giống nhau từng byte: phần cố định trước, phần đổi sau.
- Việc không gấp gửi qua Batch API: rẻ khoảng một nửa, trả kết quả trong 24 giờ.
- Model nhỏ hơn rẻ hơn tới vài chục lần; chỉ đổi khi bộ kiểm chất lượng nói vẫn đạt.

**Đọc tiếp nếu:** hoá đơn LLM của bạn tăng nhanh hơn traffic, hoặc p99 của tính năng AI vượt vài giây.
:::

::::sheet
### Công thức
- Chi phí = token vào × giá vào + token ra × giá ra
- Độ trễ ≈ thời gian tới token đầu + số token ra × thời gian mỗi token
- Tính theo tác vụ hoàn thành, cộng cả retry và vòng gọi tool

### Năm đòn bẩy
- **Cache prompt**: prefix cố định, đọc từ cache rẻ hơn nhiều
- **Batch**: khoảng 50%, kết quả trong 24 giờ
- **Model nhỏ hơn**: rẻ tới vài chục lần, phải đo chất lượng
- **Ít token ra**: giới hạn độ dài, yêu cầu ngắn
- **Ít token vào**: ít đoạn RAG hơn, tóm tắt lịch sử

### Điểm phỏng vấn
- Vì sao cache không trúng? → Prefix đổi: giờ hiện tại, id request, thứ tự tool.
- Giảm p99 nhanh nhất? → Giảm token ra và stream.
::::

## 1. Vấn đề

Chatbot hỗ trợ gửi kèm 30 trang chính sách (khoảng 20.000 token) trong mỗi câu hỏi. 50.000 câu hỏi mỗi ngày là 1 tỉ token vào; với giá giả định 3 USD cho 1 triệu token, riêng phần vào đã là 3.000 USD mỗi ngày. p99 là 9 giây.

## 2. Ý chính

Provider tính tiền và tốn thời gian theo **token**, nên chi phí đi theo độ dài prompt và câu trả lời, không theo số request. Token ra thường đắt gấp 4–8 lần token vào và sinh tuần tự, nên quyết định phần lớn độ trễ.

### 2.1 Dùng đòn bẩy nào trước?

Rẻ nhất trước: cache, batch, bớt token, sau cùng mới đổi model. Retry và vòng gọi tool gửi lại toàn bộ context, nên cũng tính vào ngân sách.

| Đòn bẩy | Dùng khi | Không dùng khi |
| --- | --- | --- |
| **Cache prompt** | phần đầu prompt dài và lặp lại | prompt ngắn hơn ngưỡng tối thiểu (thường ~1.024 token) |
| **Batch API** | job đêm, phân loại hàng loạt | người dùng đang chờ |
| Model nhỏ hơn, định tuyến theo độ khó | phân loại, trích xuất | chưa có bộ kiểm chất lượng để so |
| Giới hạn token ra | câu trả lời cho người đọc, JSON có schema | cần văn bản dài trọn vẹn |
| Bớt token vào (ít đoạn RAG, tóm tắt lịch sử) | context phình theo thời gian | đoạn bị bỏ chứa thông tin cần |

## 3. Trong Java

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

Ngôn ngữ khác: SDK Python, Node.js, Go đều trả `usage` trong mỗi phản hồi; tên trường mỗi provider một khác.

::::deep[Cache prompt hoạt động thế nào]
- Provider lưu trạng thái đã tính của **phần đầu** prompt. Request sau có cùng prefix, giống từng byte, thì phần đó được tính giá rẻ hơn nhiều và trả token đầu nhanh hơn.
- Thứ làm hỏng prefix: giờ hiện tại, id request, tên người dùng đặt trên đầu; danh sách tool đổi thứ tự; JSON từ map không sắp key.
- Có provider cache tự động, có provider cần đánh dấu điểm cache; ghi cache có thể đắt hơn đọc. Cache sống vài phút, nên traffic thưa thì ít trúng.
- Kiểm bằng số token đọc từ cache trong `usage`, theo dõi tỉ lệ này trên dashboard.
::::

## 4. Làm việc với AI

**Giao cho AI:** script ước lượng chi phí từ log `usage` thật, gom token theo tính năng và model; test kiểm prefix prompt không đổi giữa hai request.

**Tự kiểm trong code AI viết:**

- [ ] Phần cố định của prompt đứng trước; không có giờ hay id request trong đó; tool có thứ tự cố định.
- [ ] Có giới hạn token ra cho từng tính năng.
- [ ] Mỗi lời gọi ghi metric token vào, ra, đọc cache, theo model và tính năng.
- [ ] Có hạn mức token theo người dùng hoặc tenant, kiểm trước khi gọi.

## 5. Bài tập

### Bài 1: Duyệt "đã bật cache prompt"

AI mô tả "đã bật prompt caching, chi phí sẽ giảm 90%". Sau một ngày, token đọc từ cache vẫn bằng 0. Tìm lỗi và sửa.

```java
String system = "Hôm nay là " + LocalDateTime.now() + ".\n" + POLICY_DOC;
chat.prompt().system(system).user(question).call().content();
```

::::deep[Lời giải Bài 1]
`LocalDateTime.now()` đứng đầu system prompt nên prefix đổi mỗi giây, cache không bao giờ trúng; mỗi request còn có thể trả giá ghi cache.

Sửa: `POLICY_DOC` lên đầu, ngày xuống cuối (hoặc vào tin nhắn user), chỉ ghi ngày, không ghi giờ. Test: gửi hai request liên tiếp, assert token đọc từ cache lớn hơn 0; thêm cảnh báo khi tỉ lệ này tụt.
::::

### Bài 2: Đọc hoá đơn tăng gấp ba

Số request không đổi, hoá đơn tuần này gấp 3 tuần trước. Dashboard: token vào mỗi request từ 6.000 lên 19.000, tỉ lệ đọc cache từ 70% xuống 2%, bắt đầu từ bản deploy thứ Ba. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- Bản thứ Ba vừa làm prompt dài ra (thêm lịch sử đầy đủ hoặc nhiều đoạn RAG hơn), vừa làm prefix đổi (tên người dùng chèn lên đầu, hoặc thứ tự tool đổi mỗi lần khởi động).
- 15 phút: so diff prompt với bản trước; rollback hoặc tắt bằng feature flag.
- Sửa gốc: phần riêng từng người xuống sau phần cố định, sắp tool theo tên, giới hạn hoặc tóm tắt lịch sử. Cảnh báo khi tỉ lệ đọc cache tụt hoặc token vào trung bình tăng quá 30%.
::::

## Tóm tắt

- Chi phí một tác vụ = token vào × giá vào + token ra × giá ra, cộng cả retry và vòng tool.
- Token ra quyết định phần lớn độ trễ.
- Cache prompt cần prefix giống từng byte: cố định trước, đổi sau.
- Việc không gấp đi Batch API; đổi model nhỏ chỉ khi có bộ kiểm chất lượng.
- Hạn mức token theo người dùng, metric token theo model.

Đọc thêm: [Đánh giá output LLM](/posts/danh-gia-output-llm).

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
