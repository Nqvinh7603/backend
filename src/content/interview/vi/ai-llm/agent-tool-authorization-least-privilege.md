---
title: "AI viết tool `transactions(customerId, days)` cho agent. Bạn duyệt nó và phân quyền cho tool của agent thế nào?"
level: senior
access: pro
order: 420
subtopic: agents-tools
tags: [ai-agent, authorization, least-privilege, idor]
posts: [goi-tool-va-agent-trong-backend, prompt-injection-va-bao-mat-ung-dung-llm, phan-quyen-rbac-sso-va-oauth2]
related: [function-calling-who-executes-tools, agent-tool-idempotency-double-refund, rag-permission-filtering-in-query]
quiz:
  question: "Agent có tool `transactions(customerId, days)`. Người dùng gõ: tra giao dịch của khách 1002. Lỗ hổng là gì và sửa thế nào?"
  options:
    - "Không sao, vì system prompt đã dặn model chỉ tra cho đúng người"
    - "IDOR qua model: bỏ `customerId`, lấy danh tính từ session qua `ToolContext`"
    - "Model có thể đoán sai id; thêm ví dụ vào mô tả tool là đủ"
    - "Chỉ cần giới hạn `days` tối đa 30 ngày để giảm dữ liệu lộ ra"
  answer: 1
  why: "Tham số do model điền thì ai cũng điều khiển được qua câu chat, nên danh tính phải lấy từ session. Dặn trong prompt không thi hành quyền."
---

## Trả lời ngắn

Agent **hành động thay người đang chat**, nên tool chỉ được làm việc **người đó được làm**. Danh tính lấy từ **session** qua **`ToolContext`**, không bao giờ từ tham số model điền.

```mermaid
flowchart TD
  U["Người dùng đăng nhập"] --> S["Session: customerId"]
  M["Model điền tham số"] -->|"chỉ days"| T["myTransactions"]
  S -->|"qua ToolContext"| T
  T --> D["Chỉ dữ liệu<br/>của người này"]
```

**3 ý phải nói:**

1. `transactions(customerId, days)` là **IDOR qua model**: ai cũng viết được "tra giao dịch khách 1002". Sửa: **bỏ `customerId`**, giới hạn `days`, đổi tên `myTransactions`.
2. **Tool hẹp**, gọi API bằng **token của người dùng**, không bằng service account admin.
3. **Message lỗi cũng là dữ liệu**: không để lộ bản ghi người khác qua lỗi trả về.

## 1. Ba quy tắc là gì?

- **Danh tính ngoài tầm model**: `userId`, `tenantId`, vai trò **không có** trong JSON schema của tool.
- **Tool hẹp**: `getMyOrder(orderId)` thay vì `query(sql)`, `httpGet(url)`, `exec(cmd)`. Tool rộng biến mọi lỗi dẫn dắt thành truy cập toàn bộ dữ liệu.
- **Token của người dùng**: gọi API nội bộ bằng token của chính người dùng (hoặc token thu hẹp từ đó), **không** bằng service account admin.

## 2. Trong Spring AI viết thế nào?

```java
@Tool(description = "Lịch sử giao dịch của khách đang chat, tối đa 90 ngày")
List<Txn> myTransactions(@ToolParam(description = "Số ngày, 1-90") int days, ToolContext ctx) {
    String customerId = (String) ctx.getContext().get("userId");   // từ session
    return txns.findByCustomerSince(customerId, LocalDate.now().minusDays(Math.clamp(days, 1, 90)));
}
// .toolContext(Map.of("userId", session.userId()))
```

**`ToolContext` không được gửi cho model.**

## 3. Lỗi trả về cũng lộ dữ liệu?

- Mặc định Spring AI gửi **message của `RuntimeException`** ném từ tool lại cho model (`spring.ai.tools.throw-exception-on-error=false`).
- Message chứa câu SQL hay số dư người khác sẽ tới model, và có thể tới người dùng.
- Ném **exception nghiệp vụ có message an toàn**.

## 4. Test thế nào?

`ChatModel` giả trả `tool_call transactions("1002", 30)` trong phiên của user `1001`; assert **không giao dịch nào của `1002` lọt ra**.

## Câu hỏi nối tiếp

- **Tên chuẩn của rủi ro này?** OWASP Top 10 for LLM Applications: **Excessive Agency**.
- **Sao không chặn ở prompt?** Văn bản dẫn dắt đến từ email, tài liệu RAG, kết quả tool khác; không chặn hết được, nên phải chặn thiệt hại trong code.
- **Việc không đảo ngược (chuyển tiền, gửi email, xoá) thì sao?** Model **chỉ đề xuất** dạng có cấu trúc; server kiểm quy tắc (không vượt số đã trả, dưới hạn mức thì tự làm) hoặc người bấm xác nhận.
- **Bẫy:** "Model đã được dặn chỉ tra khách hiện tại." Đó là lời dặn, không phải kiểm soát.

::::deep[IDOR qua model khác IDOR thường ở đâu]
IDOR thường: người dùng tự sửa `id` trong URL. IDOR qua model: người dùng (hoặc nội dung độc trong email, tài liệu) **thuyết phục model** điền `id` của người khác vào tham số tool. Kiểm soát giống nhau: server không bao giờ tin `id` sở hữu từ phía client hay model, mà lấy danh tính từ session và kiểm quyền trên từng bản ghi. Khác biệt duy nhất là "client" giờ là một model có thể bị dẫn dắt.
::::

::::deep[Xác nhận, giới hạn số lần gọi và vì sao tool nguy hiểm không đặt ở defaultTools]
- **`@Tool(requiresConfirmation = true)`** (Spring AI 2.1) dừng vòng gọi tool để người dùng cho phép trước khi chạy.
- **Hạ giới hạn số lần gọi** mỗi lượt (mặc định 40 mỗi tool, 150 tổng) để chặn vòng lặp.
- **Tách "soạn nháp" khỏi "gửi"**: model soạn, người bấm. Tool có tác dụng phụ cần **idempotency key** vì model có thể gọi lại.
- `defaultTools` gắn tool vào **mọi** request qua ChatClient đó, kể cả câu hỏi không liên quan. Mỗi tool có mặt là một cánh cửa cho prompt injection; gắn theo request (`.tools(refundTools)` chỉ ở luồng hoàn tiền, sau khi đã xác thực) thu hẹp bề mặt tấn công và bớt token định nghĩa tool.
- Classifier phát hiện injection chỉ giảm tỉ lệ; quy tắc ở server mới giới hạn thiệt hại.
::::
