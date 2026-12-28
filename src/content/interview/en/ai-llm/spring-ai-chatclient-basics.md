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

`ChatClient` is Spring AI's API for calling an LLM, with chained calls in the style of `RestClient`. Inject the `ChatClient.Builder` that Boot has configured, then call `prompt().user(...).call().content()`.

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

## 1. Call an LLM from a controller with ChatClient

`GET /ai?question=...` reaches the `ask` method. The question becomes the user message, `call()` sends it to the model and waits, and `content()` takes out the text for the browser.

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

There is no URL or API key in the code; Boot reads them from configuration.

## 2. Set a shared system prompt with `defaultSystem`

Instructions that apply to every request (the system prompt) are set once when you build the client, so no method has to repeat them:

```java
builder.defaultSystem("You are the shop's assistant. Answer briefly.").build();
```

## 3. Get the result as a record with `entity()`

The code after this needs film titles in a `List`. A regex breaks as soon as the model words things differently, so declare a record and pass it to `entity()`:

```java
record ActorFilms(String actor, List<String> movies) { }

ActorFilms films = chatClient.prompt()
    .user("Generate the filmography for a random actor.")
    .call()
    .entity(ActorFilms.class);
```

Spring AI sends a description of the record's structure along, then turns the JSON that comes back into an object. The model still gets the structure wrong sometimes, so handle the failure too.

## Follow-up questions

- **How does `ChatClient` differ from `ChatModel`?** `ChatModel` calls one provider's model directly. `ChatClient` sits on top and adds advisors, tools and defaults.
- **When do you stream?** When the answer is long and someone is waiting, so the text appears as it is written.
- **Trap:** Assuming the LLM remembers the last question. Every `prompt()` is a new call, and without chat memory "what about the other one?" gets a guess.
