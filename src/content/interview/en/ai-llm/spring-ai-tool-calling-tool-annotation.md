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

Put `@Tool` on a Java method and pass the object to `ChatClient` with `.tools(...)`. The model only requests a tool call; your app runs the method and sends the result back.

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

## 1. Declare a tool with `@Tool` and follow the call

The model has no clock, so it can only guess at "What day is tomorrow?". Give it a method that knows the time:

```java
class DateTimeTools {
    @Tool(description = "Get the current date and time in Vietnam")
    String getCurrentDateTime() {
        return LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).toString();
    }
}

String answer = chatClient.prompt("What day is tomorrow?")
    .tools(new DateTimeTools())
    .call()
    .content();
```

That single `.call()` usually goes to the model twice:

1. The app sends the question with the tool definitions.
2. The model asks to call `getCurrentDateTime`.
3. Spring AI runs the method and sends the date and time back.
4. The model works out tomorrow and answers.

If the model needs another tool the loop goes round again, and `ChatClient` handles all of it.

## 2. The model picks a tool by its description

It can't read the method body. It sees the name, the `description` and the parameters. With two undescribed tools called `getOrder` and `findOrder`, it can easily pick the wrong one. Say what the tool returns, and describe parameters with `@ToolParam`.

## 3. `.tools(...)` adds to `.defaultTools(...)`

If the client already has order tools and one call adds a weather tool, the model sees both. So keep a refund tool out of the defaults and pass it only to the call that needs it.

## Follow-up questions

- **What is `returnDirect`?** The tool result goes straight back to the caller instead of to the model.
- **How do you declare an optional parameter?** `@ToolParam(required = false)`; by default every parameter is required.
- **Trap:** Trusting whatever arguments the model sends. A user can talk it into sending someone else's order id, so the method has to check permissions as it would for any request.
