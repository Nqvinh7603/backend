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
    - "Chạy được nhưng dễ vỡ; `entity()` đã làm sẵn việc chuyển đổi."
    - "`stream()` không có method `entity()`."
    - "Model trả text, nhưng Spring AI chuyển text có cấu trúc đó thành object giúp bạn."
---

## Trả lời ngắn

`ChatClient` là API fluent của Spring AI để gọi LLM, giống `RestClient` với HTTP. Inject `ChatClient.Builder` mà Boot đã cấu hình sẵn, rồi gọi `prompt().user(...).call().content()`.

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

## 1. Code trông thế nào?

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

## 2. System prompt đặt ở đâu?

Đặt một lần lúc tạo client:

```java
builder.defaultSystem("Bạn là trợ lý của cửa hàng, trả lời ngắn gọn.").build();
```

## 3. Lấy kết quả có cấu trúc thế nào?

```java
record ActorFilms(String actor, List<String> movies) { }

ActorFilms films = chatClient.prompt()
    .user("Generate the filmography for a random actor.")
    .call()
    .entity(ActorFilms.class);
```

## Câu hỏi nối tiếp

- **`ChatClient` khác `ChatModel` thế nào?** `ChatModel` là lớp gọi model của từng provider. `ChatClient` bọc lên trên, thêm advisor, tool và giá trị mặc định.
- **Streaming dùng khi nào?** Khi muốn hiện chữ dần dần cho người dùng thay vì chờ cả câu.
- **Bẫy:** "LLM tự nhớ câu hỏi trước." Mỗi lần gọi là độc lập; muốn nhớ phải thêm chat memory.
