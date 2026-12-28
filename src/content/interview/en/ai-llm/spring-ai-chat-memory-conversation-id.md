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

An LLM remembers nothing between two calls. Chat memory stores earlier messages under a conversation id, and an advisor inserts them into the prompt on every call.

| Part | Job |
|---|---|
| `MessageWindowChatMemory` | Keeps the last N messages, 20 by default |
| `ChatMemoryRepository` | Where they are stored: memory or JDBC |
| `MessageChatMemoryAdvisor` | Inserts the history into the prompt |

**3 points to say:**

1. The app resends history; the model does not remember.
2. One conversation id per chat session.
3. Cap the number of messages to save tokens.

## 1. Resend chat history with MessageChatMemoryAdvisor

A customer asks "Where is order 1042?", reads the answer and types "Cancel it". If the app sends only the second message, the model can't know that "it" is order 1042. The advisor below puts the session's earlier messages before the new one (code for Spring AI 1.1 and 2.0; for 2.1 see section 4):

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

Forget the id and the call throws `IllegalArgumentException`, because Spring AI has no default id.

## 2. Each chat session needs its own conversation id

Memory tells sessions apart only by the id you pass. Hard-code `"default"` to silence that exception and every customer's messages pile into one history, so one person sees another's orders. The app keeps running normally, so nothing warns you.

## 3. Store history in a database with JdbcChatMemoryRepository

By default messages sit in RAM (`InMemoryChatMemoryRepository`). A restart clears them, and with two instances each holds only part of the chat. In production, use `JdbcChatMemoryRepository` to store them in a database.

## 4. Session Memory replaces ChatMemory from Spring AI 2.1

The `ChatMemory` API is deprecated since 2.1 and goes away in 3.0. Its replacement is Session Memory, called with `.advisors(SessionAdvisors.session(sessionId))`. History is still tied to an id, as before.

## Follow-up questions

- **Why keep only 20 messages?** Every call resends the history, so a longer one costs more tokens and can overflow the context window.
- **Where does the id come from?** The server derives it from the logged-in user and the chat session.
- **Trap:** Accepting an id from the client without checking who owns it. Anyone who guesses someone else's id can carry on inside their history.
