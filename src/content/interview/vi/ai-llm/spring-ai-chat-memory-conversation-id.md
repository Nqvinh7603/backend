---
title: "Chat memory trong Spring AI hoạt động thế nào? Conversation id để làm gì?"
level: mid
access: pro
order: 820
subtopic: spring-ai
tags: [spring-ai, chat-memory, conversation]
posts: [goi-llm-tu-backend]
related: [spring-ai-chatclient-basics, llm-cost-estimation-tokens, llm-prompt-content-logging-pii]
quiz:
  question: "Chatbot dùng memory advisor của Spring AI, nhưng mọi request đều truyền cùng một conversation id cố định `\"default\"`. Hậu quả là gì?"
  options:
    - "Mọi user dùng chung một lịch sử, người này thấy ngữ cảnh của người kia"
    - "Không sao: Spring AI tự tách lịch sử theo session HTTP"
    - "Memory bị tắt, model không nhớ gì"
    - "App lỗi lúc khởi động vì id trùng"
  answer: 0
  why: "Memory lưu và đọc tin nhắn theo conversation id. Dùng chung một id thì tin của mọi user dồn vào một lịch sử và bị chèn vào prompt của nhau. Id phải được server suy ra từ user hoặc phiên chat."
  wrong:
    - "Spring AI không tự tách theo session HTTP; nó chỉ biết id bạn truyền vào."
    - "Memory vẫn chạy, chỉ là chạy sai: lịch sử bị trộn."
    - "Id trùng là hợp lệ về mặt kỹ thuật, nên không có lỗi nào báo cho bạn."
---

## Trả lời ngắn

LLM không nhớ gì giữa hai lần gọi. Chat memory lưu tin nhắn cũ theo **conversation id**, rồi một advisor chèn chúng vào prompt mỗi lần gọi.

| Thành phần | Việc |
|---|---|
| `MessageWindowChatMemory` | Giữ N tin gần nhất, mặc định 20 |
| `ChatMemoryRepository` | Nơi lưu: RAM hoặc JDBC |
| `MessageChatMemoryAdvisor` | Chèn lịch sử vào prompt |

**3 ý phải nói:**

1. App gửi lại lịch sử, model không tự nhớ.
2. Mỗi phiên chat một conversation id.
3. Giới hạn số tin để đỡ tốn token.

## 1. Code trông thế nào?

Theo docs Spring AI 1.0:

```java
ChatMemory chatMemory = MessageWindowChatMemory.builder().build();

ChatClient chatClient = ChatClient.builder(chatModel)
    .defaultAdvisors(MessageChatMemoryAdvisor.builder(chatMemory).build())
    .build();

chatClient.prompt()
    .user(question)
    .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, conversationId))
    .call()
    .content();
```

Không truyền conversation id thì lời gọi ném `IllegalArgumentException`; không có id mặc định.

## 2. Lịch sử lưu ở đâu?

Mặc định là `InMemoryChatMemoryRepository`: mất khi restart, không chia sẻ giữa các instance. Production dùng repository lưu xuống DB, ví dụ `JdbcChatMemoryRepository`.

## 3. Bản mới thay đổi gì?

Docs Spring AI 2.1 ghi API `ChatMemory` đã deprecated, thay bằng **Session Memory**: `.advisors(SessionAdvisors.session("session-abc"))`. Ý tưởng không đổi: lịch sử gắn với một id.

## Câu hỏi nối tiếp

- **Vì sao chỉ giữ 20 tin?** Lịch sử càng dài càng tốn token và có thể vượt context window.
- **Id lấy từ đâu?** Server suy ra từ user hoặc phiên, không tin id client tự gửi lên.
- **Bẫy:** dùng một id cố định cho mọi user. Lịch sử bị trộn, người này thấy nội dung của người kia.
