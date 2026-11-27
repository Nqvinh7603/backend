---
title: "Chi phí và độ trễ của LLM API: token, cache prompt, batch và chọn model"
description: "Hoá đơn và p99 của LLM API tăng theo token, không theo số request. Cách ước lượng chi phí mỗi tác vụ, giữ prefix ổn định để cache prompt trúng, dùng batch cho việc không gấp, chọn model nhỏ hơn có đo chất lượng và đặt ngân sách token theo người dùng."
date: 2026-11-27
area: system-design
level: senior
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
- Cache prompt chỉ trúng khi phần đầu prompt giống nhau từng byte: đặt phần cố định trước, phần đổi sau.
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

## 1. Vấn đề thật

Chatbot hỗ trợ gửi kèm 30 trang chính sách (khoảng 20.000 token) trong mỗi câu hỏi. 50.000 câu hỏi mỗi ngày là 1 tỉ token vào; với giá giả định 3 USD cho 1 triệu token, riêng phần vào đã là 3.000 USD mỗi ngày. p99 là 9 giây.

## 2. Vì sao đắt và chậm

**Ý chính:** provider tính tiền và tốn thời gian theo token, nên chi phí đi theo độ dài prompt và câu trả lời, không theo số request.

```mermaid
flowchart LR
  A["System prompt 1.500"] --> T["Token vào: 23.000"]
  B["Định nghĩa tool 800"] --> T
  C["Tài liệu chính sách 20.000"] --> T
  D["Lịch sử và câu hỏi 700"] --> T
  T --> M["Model"]
  M --> R["Token ra: 400"]
```

Hai điều thường bị bỏ qua:

- Giá token ra cao hơn giá token vào nhiều lần (thường 4–8 lần ở các provider lớn, tháng 11/2026), và token ra sinh tuần tự nên quyết định phần lớn độ trễ.
- Token không phải chữ. Cùng một nội dung, tiếng Việt thường tốn nhiều token hơn tiếng Anh, và đổi model có thể đổi tokenizer: đo bằng API đếm token của provider, đừng ước theo số ký tự.

| Thành phần | Ảnh hưởng chi phí | Ảnh hưởng độ trễ |
| --- | --- | --- |
| Token vào | tuyến tính theo độ dài | tăng thời gian tới token đầu |
| Token ra | đắt nhất mỗi token | gần như tuyến tính: 1.000 token ở 50 token/s là 20 s |
| Retry, vòng gọi tool | mỗi vòng gửi lại toàn bộ context | cộng dồn |

Cách tính này đúng với mọi provider và mọi ngôn ngữ; chỉ bảng giá khác nhau.

## 3. Mô hình tư duy

**Ý chính:** đặt ngân sách token cho mỗi tác vụ như ngân sách thời gian, rồi dùng đòn bẩy rẻ nhất trước: cache, batch, bớt token, sau cùng mới đổi model.

| Đòn bẩy | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cache prompt | phần đầu prompt dài và lặp lại (system prompt, tài liệu, tool) | prompt ngắn hơn ngưỡng tối thiểu của provider (thường khoảng 1.024 token) |
| Batch API | job đêm, phân loại hàng loạt, sinh embedding | người dùng đang chờ |
| Model nhỏ hơn, hoặc định tuyến theo độ khó | tác vụ hẹp: phân loại, trích xuất | chưa có bộ kiểm chất lượng để so |
| Giới hạn token ra | câu trả lời cho người đọc, JSON có schema | cần văn bản dài trọn vẹn (bị cắt giữa chừng) |
| Bớt token vào (ít đoạn RAG, tóm tắt lịch sử) | context phình theo thời gian | đoạn bị bỏ chứa thông tin cần |
| Cache câu trả lời theo key | câu hỏi lặp đúng nguyên văn (FAQ) | câu trả lời phụ thuộc dữ liệu riêng từng người |

Ước lượng trước khi xây theo kiểu [back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope): số tác vụ/ngày × token mỗi tác vụ × giá.

## 4. Trong Java

**Ý chính:** đọc `Usage` sau mỗi lời gọi, gắn metric theo model, và chặn theo ngân sách token của từng người dùng trước khi gọi.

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

Ngôn ngữ khác: SDK Python, Node.js, Go đều trả `usage` trong mỗi phản hồi; tên trường mỗi provider một khác. Hạn mức theo người dùng là bài toán [rate limiting](/posts/rate-limiting-thuat-toan-va-redis), chỉ đổi đơn vị từ request sang token.

::::deep[Cache prompt: cơ chế, giá và cách kiểm (tháng 11/2026)]

- Cả Anthropic và OpenAI đều cache theo **prefix**: phần đầu prompt phải giống hệt lần trước. Một byte khác ở đầu (giờ hiện tại, id request, thứ tự tool, JSON không sắp key) là mất cache cho mọi thứ phía sau.
- **Anthropic**: đánh dấu `cache_control` trên khối cần cache, hoặc bật tự động ở cấp request. Thời gian sống mặc định 5 phút (mỗi lần đọc làm mới), tuỳ chọn 1 giờ. Ghi cache đắt hơn giá vào thường (1,25× với 5 phút, 2× với 1 giờ); đọc cache khoảng 0,1× hoặc thấp hơn ở model mới. Kiểm bằng `usage.cache_read_input_tokens`.
- **OpenAI**: cache tự động với prefix từ khoảng 1.024 token; đọc cache được giảm giá (tài liệu ghi "tới 95%"). Kiểm bằng `usage.input_tokens_details.cached_tokens`.
- Cache gắn với từng model: định tuyến qua nhiều model là chia nhỏ cache.

Ví dụ request Anthropic qua HTTP, phần chính sách được cache:

```json
{
  "model": "<model-id>",
  "max_tokens": 1024,
  "system": [
    { "type": "text", "text": "<30 trang chính sách>", "cache_control": { "type": "ephemeral" } }
  ],
  "messages": [{ "role": "user", "content": "Đổi trả trong bao nhiêu ngày?" }]
}
```

Tính lại ví dụ ở mục 1: request đến liên tục (cách nhau dưới 5 phút) nên cache luôn ấm. 1 tỉ token đọc từ cache ở 0,1× là khoảng 300 USD/ngày thay cho 3.000 USD, cộng một ít tiền ghi cache. Thời gian tới token đầu cũng giảm vì provider không phải xử lý lại 20.000 token.
::::

::::deep[Batch API, định tuyến model và rate limit theo token]

- **Batch**: Anthropic Message Batches và OpenAI Batch API đều giảm khoảng 50% so với gọi thường, kết quả trong tối đa 24 giờ. Kết quả có thể về không theo thứ tự: luôn gắn `custom_id` và ghép theo id. Với OpenAI, batch không tính vào rate limit thường.
- **Định tuyến**: gửi trước cho model nhỏ, chỉ đẩy lên model lớn khi model nhỏ báo không chắc hoặc kiểm tra tự động không đạt. Đo trên tác vụ hoàn thành: model rẻ mà phải gọi lại 3 lần chưa chắc rẻ. Trước khi xây chuỗi nhiều model, thử model mạnh với mức suy nghĩ (effort) thấp hơn.
- Giá chênh nhau rất lớn giữa các model trong cùng một provider (tới vài chục lần, tháng 11/2026); bảng giá đổi vài tháng một lần, nên để giá trong cấu hình, không hard-code.
- **Rate limit** của provider tính theo request/phút và token/phút (vào, ra). Một prompt dài có thể chạm giới hạn token khi số request còn thấp.
- **Độ trễ**: stream không giảm tổng thời gian nhưng cho chữ đầu tiên sớm ([bài 1](/posts/goi-llm-tu-backend)); giảm token ra là cách giảm p99 rõ nhất.
- Cache câu trả lời theo key đi theo mẫu [cache-aside](/posts/cache-aside-va-invalidation): key gồm câu hỏi đã chuẩn hoá, phiên bản prompt và model; đổi prompt thì đổi key.
::::

## 5. Làm việc với AI

**Ý chính:** AI viết code gọi LLM chạy được nhưng hiếm khi để ý token; bạn kiểm thứ tự prompt, giới hạn và metric.

**Giao cho AI:** viết script ước lượng chi phí từ log `usage` thật, gom token theo tính năng và model; viết test kiểm prefix prompt không đổi giữa hai request.

**Tự kiểm trong code AI viết:**

- [ ] Phần cố định của prompt (system, tool, tài liệu) đứng trước; không có giờ hiện tại hay id request trong đó.
- [ ] Danh sách tool và JSON trong prompt có thứ tự cố định.
- [ ] Có giới hạn token ra cho từng tính năng.
- [ ] Mỗi lời gọi ghi metric token vào, token ra, token đọc cache, theo model và tính năng.
- [ ] Có hạn mức token theo người dùng hoặc tenant, kiểm trước khi gọi.
- [ ] Việc không gấp đi qua batch, không chạy 16 thread gọi API thường.
- [ ] Giá nằm trong cấu hình, không hard-code trong code.

**Prompt mẫu:**

```text
Đây là code dựng prompt và gọi LLM của tính năng hỗ trợ khách hàng.
1. Liệt kê các phần của prompt theo thứ tự gửi đi; đánh dấu phần nào đổi giữa hai request.
2. Chỉ ra mọi thứ làm prefix đổi (giờ, id, thứ tự tool, map không sắp key).
3. Ước lượng token vào và ra mỗi request, và chi phí/ngày với 50.000 request, giá đặt ở biến.
4. Đề xuất thay đổi theo thứ tự tiết kiệm nhiều nhất. Chưa sửa code.
```

## 6. Bài tập thời AI

**Ý chính:** luyện phán đoán: tìm thứ làm hỏng cache, chọn batch hay gọi thường, đọc hoá đơn tăng bất thường.

### Bài 1: Duyệt "đã bật cache prompt"

AI sửa code, mô tả "đã bật prompt caching, chi phí sẽ giảm 90%". Sau một ngày, `cache_read_input_tokens` vẫn bằng 0. Tìm lỗi và sửa.

```java
String system = "Hôm nay là " + LocalDateTime.now() + ".\n" + POLICY_DOC;
chat.prompt().system(system).user(question).call().content();
```

::::deep[Lời giải Bài 1]
`LocalDateTime.now()` đứng đầu system prompt nên prefix đổi mỗi giây, cache không bao giờ trúng; tệ hơn, mỗi request còn trả giá ghi cache.

Sửa: đặt `POLICY_DOC` lên đầu, chuyển ngày xuống cuối (hoặc vào tin nhắn user), và chỉ ghi ngày, không ghi giờ. Kiểm bằng test gửi hai request liên tiếp và assert số token đọc từ cache lớn hơn 0; thêm metric tỉ lệ token đọc cache để thấy khi nó tụt.
::::

### Bài 2: Chọn giữa hai cách phân loại 200.000 review mỗi đêm

AI đưa hai phương án: **gọi API thường với 16 thread** và **Batch API**. Kết quả cần có trước 8 giờ sáng hôm sau. Chọn, giải thích, nêu điều kiện làm lựa chọn đổi.

::::deep[Lời giải Bài 2]
Chọn **Batch API**: rẻ khoảng một nửa, không phải tự xử lý 429 và retry cho 200.000 request, và 24 giờ là giới hạn trên, thường xong sớm hơn. Nộp batch ngay sau nửa đêm; nếu tới 6 giờ chưa xong thì chạy phần còn thiếu qua API thường.

Đổi sang gọi thường khi cần kết quả trong vài phút (kiểm duyệt nội dung trước khi hiển thị), hoặc khi provider bạn dùng không có batch cho model đó. Khi đó dùng model nhỏ hơn và giới hạn số lời gọi cùng lúc theo rate limit.
::::

### Bài 3: Đọc hoá đơn tăng gấp ba

Số request mỗi ngày không đổi, hoá đơn tuần này gấp 3 tuần trước. Dashboard: token vào mỗi request từ 6.000 lên 19.000, tỉ lệ token đọc cache từ 70% xuống 2%, bắt đầu từ bản deploy thứ Ba. Chẩn đoán, việc làm trong 15 phút và sửa gốc.

::::deep[Lời giải Bài 3]
- Bản deploy thứ Ba có hai thay đổi. Prompt dài ra: thêm lịch sử hội thoại đầy đủ hoặc nhiều đoạn RAG hơn. Prefix bị đổi: ví dụ tên người dùng chèn lên đầu system prompt, hoặc thứ tự tool đổi mỗi lần khởi động.
- 15 phút: so diff prompt của bản thứ Ba với bản trước; rollback hoặc tắt bằng feature flag nếu tìm thấy.
- Sửa gốc: đưa phần riêng từng người xuống sau phần cố định, sắp tool theo tên, giới hạn số lượt lịch sử hoặc tóm tắt lịch sử cũ. Thêm cảnh báo khi tỉ lệ đọc cache tụt dưới ngưỡng hoặc token vào trung bình tăng quá 30%.
::::

## Ghi nhớ

- [ ] Tính được chi phí một tác vụ từ token vào, token ra và giá, cộng cả retry.
- [ ] Giải thích được vì sao token ra quyết định phần lớn độ trễ.
- [ ] Sắp prompt để cache trúng và kiểm được bằng số token đọc từ cache.
- [ ] Biết khi nào dùng Batch API và khi nào không.
- [ ] Đặt hạn mức token theo người dùng và metric token theo model.
- [ ] Duyệt code AI viết theo checklist ở mục 5, tìm thứ làm hỏng prefix.

Tham khảo (kiểm tháng 11/2026): [Spring AI usage](https://docs.spring.io/spring-ai/reference/api/usage-handling.html), [Claude prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching), [OpenAI prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching), [OpenAI Batch API](https://developers.openai.com/api/docs/guides/batch).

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
