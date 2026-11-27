---
title: "How does function calling (tool calling) work, and who actually executes the tool?"
level: mid
access: free
order: 320
tags: [tool-calling, function-calling, ai-agent, spring-ai]
posts: [goi-tool-va-agent-trong-backend]
related: [agent-tool-idempotency-double-refund, agent-tool-authorization-least-privilege, what-is-agents-md]
---

## Short answer

The application sends the model a list of tools with names, descriptions and JSON schemas for their arguments. The model runs nothing; it returns `tool_calls` with a tool name and arguments. Your application code decides whether to run it, runs it, sends the result back, and repeats until the model answers without a tool call. An agent is that loop with several self-directed steps.

## Deep dive

### The loop

1. The request carries the conversation and tool definitions.
2. The model returns `tool_calls`, for example `proposeRefund("ORD-1042", 1500000)`.
3. The application checks permissions and arguments, runs the tool, sends the result back as a message.
4. The model reads the result, calls another tool or answers.

Every turn resends the whole conversation, so the number of turns drives tokens and latency.

### In Spring AI 2.x

- Declare tools with `@Tool(description = ...)` and `@ToolParam`; pass them with `.tools(...)`.
- `ToolCallingAdvisor` is auto-registered in `ChatClient` and runs the loop; `ToolCallingManager` executes tools.
- `ToolContext` carries data not sent to the model, such as `userId` and `tenantId`.
- Per-user-turn limits: `spring.ai.tools.limits.max-calls-per-tool-default` defaults to 40, `max-total-tool-calls` to 150.
- `@Tool(returnDirect = true)` returns the result straight to the caller without going through the model.

### Design consequence

Since the model only proposes, every control lives in the tool code: authenticate as the user, validate arguments like Internet input, idempotency for side-effecting tools, audit.

## Tips & follow-ups

- Mention that the tool description drives which tool the model picks; say what it does and what it doesn't.
- Follow-up: "When don't you need an agent?" → fixed processes: the LLM only extracts `{orderId, newAddress}`, the rest is code.
- MCP standardises exposing tools to many clients, but doesn't change the permission and idempotency rules.
