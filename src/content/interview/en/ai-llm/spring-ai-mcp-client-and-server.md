---
title: "What is MCP? How does Spring AI act as an MCP client and an MCP server?"
level: senior
access: pro
order: 850
subtopic: spring-ai
tags: [spring-ai, mcp, tool-calling]
posts: [goi-tool-va-agent-trong-backend]
related: [spring-ai-tool-calling-tool-annotation, agent-tool-authorization-least-privilege, prompt-injection-what-and-why]
quiz:
  question: "You build an MCP server with Spring AI's WebMVC starter and expose it on the internal network with no extra configuration. What is the biggest risk?"
  options:
    - "The server cannot start without a model"
    - "The tools can only be called over STDIO"
    - "The HTTP endpoint has no authentication: anyone who can reach it can call the tools"
    - "MCP sends your data to the model provider by itself"
  answer: 2
  why: "Per the Spring AI docs, the HTTP transports of an MCP server expose an unauthenticated endpoint by default. You must put a security layer such as Spring Security in front of it."
  wrong:
    - "An MCP server only offers tools; it needs no model to run."
    - "The WebMVC starter serves over HTTP; STDIO is a different transport."
    - "MCP is a protocol between your client and server; it sends data to nobody on its own."
---

## Short answer

**MCP** (Model Context Protocol) is an open protocol that lets AI apps use tools other programs provide. An MCP server offers the tools; an MCP client sits inside the AI app and calls them.

| Role | Starter | Job |
|---|---|---|
| Client | `spring-ai-starter-mcp-client` | Connects to servers, gets tools |
| Server | `spring-ai-starter-mcp-server-webmvc` | Exposes Java methods as tools |

**3 points to say:**

1. MCP standardizes how tools are provided.
2. Spring AI has starters for client and server.
3. An HTTP server must add its own authentication.

## 1. What does the client side look like?

As in the Spring AI 2.1 docs:

```yaml
spring:
  ai:
    mcp:
      client:
        streamable-http:
          connections:
            orders:
              url: http://localhost:8081
```

```java
@Autowired SyncMcpToolCallbackProvider mcpTools;

chatClient.prompt().user(question).tools(mcpTools).call().content();
```

## 2. What does the server side look like?

```java
@Component
class OrderTools {
    @McpTool(name = "order-status", description = "Get the status of an order")
    public String status(@McpToolParam(description = "Order id", required = true) String id) {
        return orders.statusOf(id);
    }
}
```

## 3. Which transport?

- **STDIO:** the client starts the server as a child process; good for local tools.
- **Streamable HTTP:** the server runs as a network service. Set `spring.ai.mcp.server.protocol=STREAMABLE`.

SSE is marked deprecated.

## Follow-up questions

- **How is this different from plain `@Tool`?** `@Tool` runs inside the app. MCP moves tools out of the process so several AI apps can share them.
- **Can you trust an unknown MCP server?** Not by default. Filter which tools may be used, for example with `McpToolFilter`.
- **Trap:** "MCP replaces tool calling." The model still does tool calling as before; MCP is only how tools reach the app.
