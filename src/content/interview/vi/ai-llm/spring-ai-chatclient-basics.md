---
title: "ChatClient trong Spring AI là gì? Gọi LLM từ Spring Boot thế nào?"
level: junior
access: pro
order: 810
subtopic: spring-ai
tags: [spring-ai, chatclient, llm]
posts: [goi-llm-tu-backend]
related: [function-calling-who-executes-tools, llm-call-timeout-retry-deadline, spring-ai-chat-memory-conversation-id]
quiz:
  question: "Cần LLM trả về một object `Order` thay vì một chuỗi. Với `ChatClient`, gọi thế nào?"
  options:
    - "`.call().content()` rồi tự cắt chuỗi bằng regex"
    - "`.stream().entity(Order.class)`"
    - "`.call().entity(Order.class)`"
    - "Không làm được, LLM chỉ trả về text"
  answer: 2
  why: "`.call().entity(Order.class)` yêu cầu model trả đúng cấu trúc rồi chuyển câu trả lời thành object Java. `content()` chỉ trả `String`."
  wrong:
    - "Chạy được nhưng dễ lỗi khi model đổi cách viết; `entity()` đã làm sẵn việc chuyển đổi."
    - "`stream()` không có method `entity()`."
    - "Model trả text, nhưng Spring AI chuyển text có cấu trúc đó thành object giúp bạn."
---

## Trả lời ngắn

`ChatClient` là API của Spring AI để gọi LLM, viết nối lời gọi như `RestClient`. Inject `ChatClient.Builder` mà Boot đã cấu hình, rồi gọi `prompt().user(...).call().content()`.

| Lời gọi | Trả về |
|---|---|
| `.call().content()` | `String` |
| `.call().entity(Order.class)` | Object Java |
| `.call().chatResponse()` | `ChatResponse` kèm metadata |
| `.stream().content()` | `Flux<String>` |

**3 ý phải nói:**

1. Inject `ChatClient.Builder`, không tự gọi HTTP.
2. `call()` chờ cả câu, `stream()` trả từng phần.
3. `entity()` cho kết quả có cấu trúc.

## 1. Gọi LLM từ controller bằng ChatClient

`GET /ai?question=...` gọi vào method `ask`. Câu hỏi thành tin nhắn của user, `call()` gửi nó tới model và chờ, `content()` lấy phần chữ ra trả cho trình duyệt.

```java
@RestController
class AiController {
    private final ChatClient chatClient;

    AiController(ChatClient.Builder builder) {
        this.chatClient = builder.build();
    }

    @GetMapping("/ai")
    String ask(String question) {
        return chatClient.prompt()
            .user(question)
            .call()
            .content();
    }
}
```

Trong code không có URL hay API key nào, Boot đọc chúng từ cấu hình.

## 2. Đặt system prompt chung bằng `defaultSystem`

Câu dặn áp dụng cho mọi request (system prompt) thì khai một lần lúc tạo client, khỏi chép lại ở từng method:

```java
builder.defaultSystem("Bạn là trợ lý của cửa hàng, trả lời ngắn gọn.").build();
```

## 3. Nhận kết quả thành record bằng `entity()`

Code phía sau cần tên phim nằm trong `List`. Cắt chuỗi bằng regex thì model đổi cách viết là hỏng, nên khai một record rồi đưa cho `entity()`:

```java
record ActorFilms(String actor, List<String> movies) { }

ActorFilms films = chatClient.prompt()
    .user("Generate the filmography for a random actor.")
    .call()
    .entity(ActorFilms.class);
```

Spring AI gửi kèm mô tả cấu trúc của record, rồi chuyển JSON model trả về thành object. Model vẫn có lúc trả sai cấu trúc, nên hãy xử lý cả nhánh lỗi.

## Câu hỏi nối tiếp

- **`ChatClient` khác `ChatModel` thế nào?** `ChatModel` gọi thẳng model của một provider. `ChatClient` nằm trên nó, thêm advisor, tool và giá trị mặc định.
- **Streaming dùng khi nào?** Khi câu trả lời dài và người dùng đang ngồi chờ, để chữ hiện dần ra.
- **Bẫy:** Tưởng LLM nhớ câu hỏi trước. Mỗi `prompt()` là một lần gọi mới, không thêm chat memory thì câu "còn cái kia?" sẽ bị trả lời bừa.
