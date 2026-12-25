---
title: "What is ChatClient in Spring AI? How do you call an LLM from Spring Boot?"
level: junior
access: pro
order: 810
subtopic: spring-ai
tags: [spring-ai, chatclient, llm]
posts: [goi-llm-tu-backend]
related: [function-calling-who-executes-tools, llm-call-timeout-retry-deadline, spring-ai-chat-memory-conversation-id]
quiz:
  question: "You need the LLM to return an `Order` object instead of a string. How do you call it with `ChatClient`?"
  options:
    - "`.call().content()`, then cut the string with a regex"
    - "`.stream().entity(Order.class)`"
    - "`.call().entity(Order.class)`"
    - "It cannot be done; an LLM only returns text"
  answer: 2
  why: "`.call().entity(Order.class)` asks the model for that structure and converts the answer into a Java object. `content()` only returns a `String`."
  wrong:
    - "It works but breaks easily; `entity()` already does the conversion."
    - "`stream()` has no `entity()` method."
    - "The model returns text, but Spring AI turns that structured text into an object for you."
---

## Short answer

`ChatClient` is Spring AI's fluent API for calling an LLM, much like `RestClient` for HTTP. Inject the `ChatClient.Builder` that Boot has configured, then call `prompt().user(...).call().content()`.

| Call | Returns |
|---|---|
| `.call().content()` | `String` |
| `.call().entity(Order.class)` | A Java object |
| `.call().chatResponse()` | `ChatResponse` with metadata |
| `.stream().content()` | `Flux<String>` |

**3 points to say:**

1. Inject `ChatClient.Builder`; write no HTTP calls.
2. `call()` waits for the whole answer, `stream()` returns it in parts.
3. `entity()` gives structured output.

## 1. What does the code look like?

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

## 2. Where does the system prompt go?

Set it once when building the client:

```java
builder.defaultSystem("You are the shop's assistant. Answer briefly.").build();
```

## 3. How do you get structured output?

```java
record ActorFilms(String actor, List<String> movies) { }

ActorFilms films = chatClient.prompt()
    .user("Generate the filmography for a random actor.")
    .call()
    .entity(ActorFilms.class);
```

## Follow-up questions

- **How does `ChatClient` differ from `ChatModel`?** `ChatModel` is the layer that calls one provider's model. `ChatClient` sits on top and adds advisors, tools and defaults.
- **When do you stream?** When the user should see the text appear bit by bit instead of waiting for the whole answer.
- **Trap:** "The LLM remembers the previous question." Every call is independent; to remember, add chat memory.
