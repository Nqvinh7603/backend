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

Every tool is **a public API whose parameters an attacker can control** through the model. So: **identity comes from the session**, not from parameters the model sends; **authorise on the server** inside each tool; expose **the minimum tools** per request; for **irreversible** actions (sending outside, moving money, deleting) the model **only proposes**, and server rules or a human confirm. This is **Excessive Agency**, LLM03 in the 2026 OWASP Top 10 for LLMs.

## 1. Writing a safe tool in Spring AI 2.1?

```java
@Tool(description = "Get the chatting customer's order")
OrderDto getOrder(String orderId, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("customerId");   // never sent to the model
    return orders.findByIdAndOwnerId(orderId, customerId).map(OrderDto::from)
            .orElseThrow(() -> new NotFoundException("No such order"));
}
// chat.prompt().user(q).tools(orderTools).toolContext(Map.of("customerId", session.customerId())).call()
```

- **`ToolContext`** passes data to the tool **without sending it to the model**.
- **`@Tool(requiresConfirmation = true)`** pauses the tool loop for the user's permission.
- Dangerous tools are **attached per request**, not in `defaultTools`.

## 2. Limits and leaks to watch?

- **Lower the call limits** per turn (defaults **40 per tool, 150 total**) to stop loops.
- **The message of a `RuntimeException`** in a tool is sent back to the model by default: don't put data in it.

## 3. Design rules?

- **Separate "draft" from "send"**: the model drafts, a human clicks.
- **Refunds**: the model returns a structured proposal; the server checks it (not above what was paid; below a limit it proceeds, above it a human approves).
- **Idempotency keys** for tools with side effects, since the model may call again.

## Summary

- Tools are public APIs: attackers can steer their parameters.
- Identity from the session via ToolContext; authorise inside the tool.
- Minimal tools per request; cap call counts.
- Irreversible actions: the model proposes, the server or a human decides.

## Follow-up questions

- **With an injection-detection classifier, can refunds run directly?** No: the classifier lowers the rate; server-side rules limit the damage.
- **What's wrong with a tool trusting `orderId` from the model?** It's **IDOR via the model**: check the order belongs to the chatting user.
- **Trap:** "The model only calls tools when needed, so it's fine." The model calls tools based on what it reads, malicious text included.

::::deep[Why dangerous tools don't belong in defaultTools]
`defaultTools` attaches tools to **every** request through that ChatClient, including unrelated ones (opening hours). Every tool present is a door for prompt injection. Attaching tools per request (`.tools(refundTools)` only in the refund flow, after authentication) shrinks the attack surface to when it's needed, and cuts the tool-definition tokens sent each turn.
::::
