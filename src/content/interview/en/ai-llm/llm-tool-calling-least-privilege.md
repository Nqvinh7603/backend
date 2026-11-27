---
title: "Letting an LLM call tools in the backend: how do you design permissions and confirmations safely?"
level: senior
access: pro
order: 80
tags: [llm-security, tool-calling, excessive-agency, least-privilege, spring-ai]
posts: [prompt-injection-va-bao-mat-ung-dung-llm, phan-quyen-rbac-sso-va-oauth2]
related: [prompt-injection-what-and-why, idor-object-level-authorization]
---

## Short answer

Every tool is a public API whose parameters an attacker can steer through the model. So: take identity from the session, never from parameters the model sends; check permissions on the server inside each tool; attach the minimum set of tools per request; for irreversible actions (sending outside, moving money, deleting) the model only proposes and the server applies rules or a human confirms. This is Excessive Agency, LLM03 in the 2026 OWASP Top 10 for LLM applications.

## Deep dive

### In Spring AI 2.1

```java
@Tool(description = "Get an order of the customer in this chat")
OrderDto getOrder(String orderId, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("customerId");   // never sent to the model
    return orders.findByIdAndOwnerId(orderId, customerId).map(OrderDto::from)
            .orElseThrow(() -> new NotFoundException("No such order"));
}
// chat.prompt().user(q).tools(orderTools).toolContext(Map.of("customerId", session.customerId())).call()
```

- `ToolContext` passes data to the tool without sending it to the model.
- `@Tool(requiresConfirmation = true)` pauses the tool loop so the user can allow the call.
- Attach risky tools per request, not in `defaultTools`.
- Lower the tool-call limits per turn (default 40 per tool, 150 in total) to stop loops.
- A `RuntimeException` message from a tool is sent back to the model by default: keep data out of it.

### Design rules

- Separate "draft" from "send": the model drafts, a human clicks.
- Refunds: the model returns a structured proposal, the server checks it (never more than was paid, auto under a limit, a human approves above).
- Idempotency keys for tools with side effects, because the model may call them again.

## Tips & follow-ups

- Follow-up: "We have an injection classifier, can the refund tool run directly?" → no; the classifier lowers the rate, server rules cap the damage.
- Bonus points: spotting that a tool trusting `orderId` from the model is IDOR through the model.
