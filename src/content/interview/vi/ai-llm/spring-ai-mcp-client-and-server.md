---
title: "MCP là gì? Spring AI làm MCP client và MCP server thế nào?"
level: senior
access: pro
order: 850
subtopic: spring-ai
tags: [spring-ai, mcp, tool-calling]
posts: [goi-tool-va-agent-trong-backend]
related: [spring-ai-tool-calling-tool-annotation, agent-tool-authorization-least-privilege, prompt-injection-what-and-why]
quiz:
  question: "Bạn dựng một MCP server bằng starter WebMVC của Spring AI và mở nó ra mạng nội bộ, không cấu hình gì thêm. Rủi ro lớn nhất là gì?"
  options:
    - "Server không khởi động được vì thiếu model"
    - "Tool chỉ gọi được qua STDIO"
    - "Endpoint HTTP không có xác thực: ai tới được cũng gọi được tool"
    - "MCP tự gửi dữ liệu của bạn cho nhà cung cấp model"
  answer: 2
  why: "Theo docs Spring AI, các transport HTTP của MCP server mặc định mở endpoint không có xác thực. Bạn phải tự đặt một lớp bảo mật như Spring Security phía trước."
  wrong:
    - "MCP server chỉ cung cấp tool; nó không cần model để chạy."
    - "Starter WebMVC phục vụ qua HTTP; STDIO là một transport khác."
    - "MCP là giao thức giữa client và server của bạn, không tự gửi dữ liệu cho ai."
---

## Trả lời ngắn

MCP (Model Context Protocol) là giao thức mở để app AI dùng tool do chương trình khác cung cấp. MCP server đưa tool ra, MCP client trong app AI gọi chúng.

| Vai | Starter | Việc |
|---|---|---|
| Client | `spring-ai-starter-mcp-client` | Nối tới server, lấy tool |
| Server | `spring-ai-starter-mcp-server-webmvc` | Đưa method Java ra làm tool |

**3 ý phải nói:**

1. MCP chuẩn hoá cách cung cấp tool.
2. Spring AI có starter cho cả hai.
3. Server HTTP: tự thêm xác thực.

## 1. Tạo MCP server với `@McpTool`

Team đơn hàng có sẵn method tra trạng thái đơn. Chatbot chăm sóc khách cần nó, trợ lý nội bộ cũng cần. Để khỏi chép method vào từng app, team đó dựng một MCP server và gắn `@McpTool`:

```java
@Component
class OrderTools {
    @McpTool(name = "order-status", description = "Get the status of an order")
    public String status(@McpToolParam(description = "Order id", required = true) String id) {
        return orders.statusOf(id);
    }
}
```

## 2. Cấu hình MCP client và đưa tool vào ChatClient

App AI chỉ khai địa chỉ (theo docs Spring AI 2.1):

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

Rồi đưa các tool lấy được vào `ChatClient`:

```java
@Autowired SyncMcpToolCallbackProvider mcpTools;

chatClient.prompt().user(question).tools(mcpTools).call().content();
```

## 3. Chọn transport và thêm xác thực cho MCP server

Server chạy qua mạng thì dùng Streamable HTTP, đặt `spring.ai.mcp.server.protocol=STREAMABLE`. Endpoint này mặc định không xác thực, ai gọi tới được là tra được đơn của mọi khách. Đặt Spring Security phía trước rồi hãy mở ra.

Tool chỉ dùng trên máy mình thì chọn STDIO: client tự chạy server như một process con, không mở cổng nào. SSE đã deprecated, đừng chọn cho dự án mới.

## Câu hỏi nối tiếp

- **Khác gì `@Tool` thường?** `@Tool` chạy ngay trong app, một app dùng thì vậy là đủ. Nhiều app dùng chung mới cần MCP.
- **Server MCP lạ có tin được không?** Không mặc nhiên. Lọc tool được phép dùng, ví dụ bằng `McpToolFilter`.
- **Bẫy:** Nói MCP thay cho tool calling là lẫn hai tầng. Model vẫn yêu cầu gọi tool như cũ, MCP chỉ lo đưa tool tới app.
