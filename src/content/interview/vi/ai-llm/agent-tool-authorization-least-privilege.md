---
title: "AI viết tool `transactions(customerId, days)` cho agent. Bạn duyệt nó và phân quyền cho tool của agent thế nào?"
level: senior
access: pro
order: 340
tags: [ai-agent, authorization, least-privilege, idor]
posts: [goi-tool-va-agent-trong-backend]
related: [function-calling-who-executes-tools, agent-tool-idempotency-double-refund, rag-permission-filtering-in-query, llm-tool-calling-least-privilege]
---

## Trả lời ngắn

Agent hành động thay người dùng đang chat, nên tool chỉ được làm việc người đó được làm. Danh tính đến từ session và đi qua `ToolContext`, không nằm trong tham số model điền. Tool `transactions(customerId, days)` có lỗi IDOR qua model: ai cũng viết được "tra giao dịch của khách 1002"; sửa bằng cách bỏ `customerId`, lấy từ `ToolContext`, giới hạn `days` và đổi tên thành `myTransactions`.

## Giải thích sâu

### Ba quy tắc

- **Danh tính ngoài tầm model**: `userId`, `tenantId`, vai trò không có trong JSON schema của tool.
- **Tool hẹp**: `getMyOrder(orderId)` thay vì `query(sql)`, `httpGet(url)` hay `exec(cmd)`. Tool rộng biến mọi lỗi dẫn dắt thành truy cập toàn bộ dữ liệu.
- **Token của người dùng**: agent gọi API nội bộ bằng token của chính người dùng hoặc token thu hẹp từ đó, không bằng service account admin.

### Trong Spring AI

```java
@Tool(description = "Lịch sử giao dịch của khách đang chat, tối đa 90 ngày")
List<Txn> myTransactions(@ToolParam(description = "Số ngày, 1-90") int days, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("userId");   // từ session
    return txns.findByCustomerSince(customerId, LocalDate.now().minusDays(Math.clamp(days, 1, 90)));
}
// .toolContext(Map.of("userId", session.userId()))
```

`ToolContext` không được gửi cho model.

### Lỗi trả về cũng là dữ liệu lộ ra

Mặc định Spring AI gửi message của `RuntimeException` ném từ tool lại cho model (`spring.ai.tools.throw-exception-on-error=false`). Message chứa câu SQL hay số dư của người khác sẽ tới model và có thể tới người dùng. Ném exception nghiệp vụ có message an toàn.

### Test

`ChatModel` giả trả `tool_call transactions("1002", 30)` trong phiên của user `1001`, assert không giao dịch nào của `1002` lọt ra.

## Mẹo trả lời / Câu hỏi nối tiếp

- Gọi đúng tên: OWASP Top 10 for LLM Applications có mục Excessive Agency.
- Văn bản dẫn dắt đến từ email, tài liệu RAG, kết quả tool khác; không chặn hết ở prompt nên phải chặn thiệt hại trong code.
- **Hiểu lầm thường gặp:** "model đã được dặn chỉ tra khách hiện tại". Đó là lời dặn, không phải kiểm soát.
