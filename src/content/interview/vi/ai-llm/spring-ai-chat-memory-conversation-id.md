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

LLM không nhớ gì giữa hai lần gọi. Chat memory lưu tin nhắn cũ theo conversation id, rồi một advisor chèn chúng vào prompt mỗi lần gọi.

| Thành phần | Việc |
|---|---|
| `MessageWindowChatMemory` | Giữ N tin gần nhất, mặc định 20 |
| `ChatMemoryRepository` | Nơi lưu: RAM hoặc JDBC |
| `MessageChatMemoryAdvisor` | Chèn lịch sử vào prompt |

**3 ý phải nói:**

1. App gửi lại lịch sử, model không tự nhớ.
2. Mỗi phiên chat một conversation id.
3. Giới hạn số tin để đỡ tốn token.

## 1. Gửi lại lịch sử bằng MessageChatMemoryAdvisor

Khách hỏi "Đơn 1042 tới đâu rồi?", đọc trả lời xong gõ tiếp "Huỷ nó đi". Nếu app chỉ gửi câu thứ hai, model không thể biết "nó" là đơn 1042. Advisor dưới đây chèn các tin cũ của phiên vào trước câu mới (code theo docs Spring AI 1.0):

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

Quên truyền id thì ném `IllegalArgumentException`, vì không có id mặc định.

## 2. Mỗi phiên chat một conversation id

Memory chỉ phân biệt các phiên bằng id bạn truyền vào. Ghi cứng `"default"` cho hết exception trên thì tin của mọi khách dồn vào một lịch sử, người này thấy chuyện đơn hàng của người kia. App vẫn chạy, không báo lỗi gì.

## 3. Lưu lịch sử bằng JdbcChatMemoryRepository

Mặc định tin nhắn nằm trong RAM (`InMemoryChatMemoryRepository`). Restart là hết, chạy hai instance thì mỗi bên giữ một phần. Production nên dùng `JdbcChatMemoryRepository`, lưu xuống DB.

## 4. Session Memory thay ChatMemory từ 2.1

API `ChatMemory` đã deprecated từ 2.1 và sẽ bị bỏ ở 3.0. Bản thay thế là Session Memory, gọi bằng `.advisors(SessionAdvisors.session(sessionId))`, vẫn gắn lịch sử với một id.

## Câu hỏi nối tiếp

- **Vì sao chỉ giữ 20 tin?** Lịch sử được gửi lại mỗi lần, càng dài càng tốn token, dễ vượt context window.
- **Id lấy từ đâu?** Server suy ra từ user đã đăng nhập và phiên chat.
- **Bẫy:** Nhận id client gửi lên mà không kiểm chủ. Ai đoán được id của người khác là chat tiếp được trong lịch sử của họ.
