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

MCP (Model Context Protocol) is an open protocol that lets AI apps use tools other programs provide. An MCP server offers the tools; an MCP client inside the AI app calls them.

| Role | Starter | Job |
|---|---|---|
| Client | `spring-ai-starter-mcp-client` | Connects to servers, gets tools |
| Server | `spring-ai-starter-mcp-server-webmvc` | Exposes Java methods as tools |

**3 points to say:**

1. MCP standardizes how tools are provided.
2. Spring AI has starters for client and server.
3. An HTTP server must add its own authentication.

## 1. Build an MCP server with `@McpTool`

The orders team already has a method that looks up an order's status. The support chatbot needs it, and so does the internal assistant. To avoid copying it into each app, the team runs an MCP server and adds `@McpTool`:

```java
@Component
class OrderTools {
    @McpTool(name = "order-status", description = "Get the status of an order")
    public String status(@McpToolParam(description = "Order id", required = true) String id) {
        return orders.statusOf(id);
    }
}
```

## 2. Configure the MCP client and pass tools to ChatClient

The AI app only declares the address (from the Spring AI 2.1 docs):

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

Then it passes the tools it received to `ChatClient`:

```java
@Autowired SyncMcpToolCallbackProvider mcpTools;

chatClient.prompt().user(question).tools(mcpTools).call().content();
```

## 3. Choose a transport and add authentication to the server

A server reached over the network uses Streamable HTTP; set `spring.ai.mcp.server.protocol=STREAMABLE`. By default this endpoint has no authentication, so anyone who can reach it can look up any customer's order. Put Spring Security in front before you open it.

For a tool used only on your own machine, choose STDIO: the client starts the server as a child process and no port is opened. SSE is deprecated, so don't pick it for a new project.

## Follow-up questions

- **How is this different from plain `@Tool`?** `@Tool` runs inside the app, which is enough when one app uses it. MCP is for tools several apps share.
- **Can you trust an unknown MCP server?** Not by default. Filter which tools may be used, for example with `McpToolFilter`.
- **Trap:** Saying MCP replaces tool calling mixes up two layers. The model still requests tool calls as before; MCP only gets the tools to the app.
