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
---

## Short answer

The model **executes nothing**: it only returns a **tool-call proposal** (name + arguments). **Your application code** decides whether to run it, runs it, sends the result back, and loops until the model finishes answering.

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

1. The model only returns **`tool_calls`**; the **application** is the one calling APIs. An **agent** is that loop with many self-chosen steps.
2. **Tool descriptions** decide which tool the model picks and how it fills the arguments.
3. **Permissions, argument checks, idempotency, audit** all live in the tool code, not in the prompt.

## 1. What does the application send to the model?

A list of tools, each with:

- **A name**: e.g. `proposeRefund`.
- **A description**: what the tool does and does **not** do. The model relies on it to choose a tool.
- **A JSON schema** for the arguments.

## 2. How does the loop work?

1. The request contains the conversation and the tool definitions.
2. The model returns `tool_calls`, e.g. `proposeRefund("ORD-1042", 1500000)`.
3. The application **checks permissions and arguments**, runs the tool, and sends the result back as a message.
4. The model reads the result, then calls another tool or answers.

Every turn resends **the whole conversation**, so the number of turns drives tokens and latency.

## 3. How do you write it in Spring AI 2.x?

```java
class OrderTools {
    @Tool(description = "Propose a refund, does NOT move money")
    Proposal proposeRefund(@ToolParam(description = "Order id") String orderId, long amount) { ... }
}

chatClient.prompt(question).tools(new OrderTools()).call().content();
```

- `ToolCallingAdvisor` registers itself in `ChatClient` and runs the whole loop; `ToolCallingManager` executes the tools.
- `ToolContext` carries data that is **not sent to the model**, such as `userId`, `tenantId`.
- `@Tool(returnDirect = true)`: returns the result straight to the caller, skipping the model.

## 4. Why does this matter for design?

The model only proposes, so **every control lives in the tool code**:

- **Authorize by the user** asking, not by what the model says.
- **Validate arguments** as if they came from the Internet.
- **Idempotency** for tools with side effects (refunds, emails).
- **Audit** every call.

## Follow-up questions

- **When don't you need an agent?** When the flow is fixed: the LLM only extracts `{orderId, newAddress}` and the rest is plain code.
- **How do you stop an endless tool-call loop?** Spring AI limits each user turn: `spring.ai.tools.limits.max-calls-per-tool-default` (default 40) and `max-total-tool-calls` (default 150).
- **What does MCP change?** It standardizes how tools are exposed to many clients, but doesn't change the rules on permissions and idempotency.
- **Trap:** "The model calls my API." No; the model only writes a proposal, and the application is the one that calls.
