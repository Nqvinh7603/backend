---
title: "How does chat memory work in Spring AI? What is the conversation id for?"
level: mid
access: pro
order: 820
subtopic: spring-ai
tags: [spring-ai, chat-memory, conversation]
posts: [goi-llm-tu-backend]
related: [spring-ai-chatclient-basics, llm-cost-estimation-tokens, llm-prompt-content-logging-pii]
quiz:
  question: "A chatbot uses a Spring AI memory advisor, but every request passes the same fixed conversation id `\"default\"`. What is the result?"
  options:
    - "All users share one history; one user sees another's context"
    - "Nothing: Spring AI splits history by HTTP session itself"
    - "Memory is turned off and the model remembers nothing"
    - "The app fails at startup because of the duplicate id"
  answer: 0
  why: "Memory stores and reads messages by conversation id. With one shared id, every user's messages land in one history and get inserted into each other's prompts. The server must derive the id from the user or chat session."
  wrong:
    - "Spring AI does not split by HTTP session; it only knows the id you pass."
    - "Memory still runs, just wrongly: the histories are mixed."
    - "A repeated id is technically valid, so nothing reports an error."
---

## Short answer

An LLM remembers nothing between two calls. Chat memory stores earlier messages under a **conversation id**, and an advisor inserts them into the prompt on every call. Each chat session needs its own id.

| Part | Job |
|---|---|
| `MessageWindowChatMemory` | Keeps the last N messages, 20 by default |
| `ChatMemoryRepository` | Where they are stored: memory or JDBC |
| `MessageChatMemoryAdvisor` | Inserts the history into the prompt |

**3 points to say:**

1. Memory means the app resends history; the model does not remember.
2. One conversation id per chat session.
3. Cap the number of messages to save tokens.

## 1. What does the code look like?

As in the Spring AI 1.0 docs:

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

A call without a conversation id throws `IllegalArgumentException`; there is no default id.

## 2. Where is the history stored?

The default is `InMemoryChatMemoryRepository`: lost on restart and not shared between instances. Production uses a repository backed by a database, such as `JdbcChatMemoryRepository`.

## 3. What changed in newer versions?

The Spring AI 2.1 docs mark the `ChatMemory` API as deprecated in favour of **Session Memory**: `.advisors(SessionAdvisors.session("session-abc"))`. The idea is the same: history is tied to an id.

## Follow-up questions

- **Why keep only 20 messages?** A longer history costs more tokens and can overflow the context window.
- **Where does the id come from?** The server derives it from the user or session; it does not trust an id sent by the client.
- **Trap:** one fixed id for every user. Histories mix, and one user sees another's content.
