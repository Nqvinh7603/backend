---
title: "How does function calling (tool calling) work, and who actually executes the tool?"
level: junior
access: free
order: 110
subtopic: basics
tags: [tool-calling, function-calling, ai-agent, spring-ai]
posts: [goi-tool-va-agent-trong-backend]
related: [agent-tool-idempotency-double-refund, agent-tool-authorization-least-privilege, where-to-enforce-conventions-for-agents]
quiz:
  question: "The model returns a `tool_calls` entry for `getWeather(city=Hanoi)`. Who calls the weather API?"
  options:
    - "The model, since it decided to call the tool and filled in the arguments"
    - "The application code: it runs the tool and sends the result back to the model"
    - "The LLM provider calls the API on the application's behalf, server side"
    - "Nobody; the model makes up the weather from its training data"
  answer: 1
  why: "The model only proposes a tool name and arguments; the application decides whether to run it, runs it, and returns the result. That is why permissions, argument checks and audit live in the tool code."
  wrong:
    - "The model only produces text: a tool name and arguments. It has no network access to call the API itself."
    - "For a function you define, the provider only passes the model's request back; it knows neither the endpoint nor its credentials."
    - "Returning `tool_calls` means the model is asking for real data instead of guessing; it waits for the app's result before answering."
---

## Short answer

The model **runs nothing**: it only returns **a proposal to call a tool** (name + arguments). **Your application code** decides whether to run it, runs it, sends the result back, and loops until the model finishes.

```mermaid
sequenceDiagram
  participant A as Application
  participant M as Model
  A->>M: Question + tool definitions
  M-->>A: Proposed tool_calls
  A->>A: Check permissions, run tool
  A->>M: Tool result
  M-->>A: Final answer
```

**3 points to say:**

1. The application is what calls the API.
2. Tool descriptions decide what the model picks.
3. Permissions and argument checks live in tool code.

## 1. How does the loop run?

Like a boss writing a note "call the supplier for a price": the boss doesn't call, the assistant (the application) calls and reports back.

- The app sends the question + a list of tools (name, description, argument schema).
- The model returns `tool_calls`: `getWeather(city=Hanoi)`.
- The app runs the tool and sends the result back; the model answers or proposes another tool.

## 2. What does it look like in Spring AI?

```java
class WeatherTools {
    @Tool(description = "Current weather for a city")
    String getWeather(String city) { return weatherApi.current(city); }
}
chatClient.prompt("What's Hanoi like today?").tools(new WeatherTools()).call().content();
```

## 3. Why does this matter for design?

Because the model can propose anything, including under prompt injection. Permission checks, argument validation, idempotency and audit must live in the tool code.

## Follow-up questions

- **What is an agent?** This same loop, with the model deciding many steps in a row.
- **How do you write tool descriptions?** Say clearly when to use it, what arguments mean, and the limits.
- **Does the provider never run tools?** Provider-hosted tools (web search, code execution) do run on the provider side; tools you define always run in your code. Field names differ too: OpenAI `tool_calls`, Anthropic `tool_use` blocks.
- **Trap:** "The model calls the weather API itself." The model only proposes; the application calls.
