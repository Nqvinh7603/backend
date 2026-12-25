---
title: "How do you write tool calling in Spring AI? How does @Tool work?"
level: mid
access: pro
order: 840
subtopic: spring-ai
tags: [spring-ai, tool-calling, agent]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-authorization-least-privilege, agent-tool-idempotency-double-refund]
quiz:
  question: "A `ChatClient` has `.defaultTools(new OrderTools())`. One call adds `.tools(new WeatherTools())`. Which tools does the model see on that call?"
  options:
    - "Only `WeatherTools`: `.tools(...)` replaces the defaults"
    - "Both `OrderTools` and `WeatherTools`"
    - "Only `OrderTools`: defaults always win"
    - "None, because the two declarations conflict"
  answer: 1
  why: "Per-call `.tools(...)` appends to the client's defaults; it does not replace them. The list sent to the model is the union of `.defaultTools(...)` and `.tools(...)`."
  wrong:
    - "`.tools(...)` appends to the default tools; it does not replace them."
    - "The per-call tool is not dropped; it is merged with the defaults."
    - "The two declarations are meant to be used together; they do not conflict."
---

## Short answer

Put `@Tool` on a Java method and pass the object to `ChatClient` with `.tools(...)`. The model only **requests** a tool call; your app runs the method and sends the result back.

| API | Job |
|---|---|
| `@Tool(description = ...)` | Declares a tool |
| `@ToolParam` | Describes one parameter |
| `.tools(obj)` | Tools for one call |
| `.defaultTools(obj)` | Tools for every call |

**3 points to say:**

1. The model requests; the app executes.
2. The `description` helps the model pick the right tool.
3. Risky tools: check permissions in the app.

## 1. What does the code look like?

```java
class DateTimeTools {
    @Tool(description = "Get the current date and time in the user's timezone")
    String getCurrentDateTime() {
        return LocalDateTime.now().toString();
    }
}

String answer = chatClient.prompt("What day is tomorrow?")
    .tools(new DateTimeTools())
    .call()
    .content();
```

## 2. How does the tool loop run?

1. The app sends the prompt with the tool definitions.
2. The model answers with a tool call request and its arguments.
3. Spring AI runs the method and sends the result back to the model.
4. This repeats until the model answers without calling a tool.

With `ChatClient`, Spring AI runs the whole loop for you.

## 3. Why does the `description` matter?

The model only reads the name and the description to decide which tool to call. Without a description only the method name is left, which is rarely clear enough.

## Follow-up questions

- **What is `returnDirect`?** The tool result goes straight back to the caller instead of to the model.
- **How do you declare an optional parameter?** `@ToolParam(required = false)`; by default every parameter is required.
- **Trap:** "The model calls your API itself." The model cannot touch your systems; the app runs the tool, so the app must check permissions and arguments.
