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

The model only returns a proposal: a tool name and arguments. Your code decides whether to run it, runs it, and sends the result back so the model can write the answer.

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
2. The model picks a tool from its description.
3. Check permissions and arguments in the tool code.

## 1. The model returns `tool_calls`, the app calls the API

A user asks "What's Hanoi like today?". The app sends that to the model with a list of tools: name, description, argument schema. The model returns a `tool_calls` entry naming `getWeather` with `city` set to `Hanoi`, and stops.

No weather API has been called yet. The app reads the entry, calls the API itself, adds the result to the conversation and asks the model again. This time the model writes the answer or asks for another tool.

## 2. Spring AI runs the tool-calling loop

```java
class WeatherTools {
    @Tool(description = "Current weather for a city")
    String getWeather(String city) { return weatherApi.current(city); }
}
chatClient.prompt("What's Hanoi like today?").tools(new WeatherTools()).call().content();
```

Reading this, you might think the model calls `getWeather`. In fact Spring AI receives the proposal and calls that Java method inside your own process, over your network and with your credentials.

## 3. Check permissions and arguments in tool code

The model can propose anything, especially when some text in the conversation carries hidden instructions (prompt injection). So tool code has to check permissions and arguments the way a public endpoint does. A tool that writes data also needs protection against duplicate calls, and an audit log.

## Follow-up questions

- **How is an agent different?** It is the same loop, with the model deciding step after step until the job is done.
- **What goes in a tool description?** When to use it, what each argument means, and its limits.
- **Does the provider ever run tools?** Yes, the ones it hosts, such as web search or code execution. Field names vary too: OpenAI uses `tool_calls`, Anthropic uses `tool_use` blocks.
- **Trap:** Saying the model calls the weather API. People who believe that forget permission checks, because they assume the model's side took care of it.
