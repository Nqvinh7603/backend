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
  wrong:
    - "Prompt chỉ là lời dặn, không phải cơ chế phân quyền; một câu chat khéo là model vẫn điền id của người khác."
    - "Model điền đúng id 1002 như được yêu cầu. Vấn đề là không ai kiểm người đang chat có quyền xem khách đó."
    - "Ít ngày hơn thì lộ ít hơn, nhưng vẫn là giao dịch của người khác. Lỗi nằm ở chỗ thiếu kiểm quyền."
---

## Trả lời ngắn

Agent **làm việc thay người đang chat**, nên tool chỉ được làm việc **người đó được làm**. Danh tính lấy từ **session**, không bao giờ từ **tham số do model điền**.

```mermaid
flowchart TD
  U["Người dùng đăng nhập"] --> S["Session: customerId"]
  M["Model điền tham số"] -->|"chỉ days"| T["myTransactions"]
  S -->|"qua ToolContext"| T
  T --> D["Chỉ dữ liệu<br/>của người này"]
```

**3 ý phải nói:**

1. Bỏ tham số `customerId` khỏi tool.
2. Gọi API bằng token của chính người dùng.
3. Dặn trong prompt không phải là kiểm quyền.

## 1. Lỗ hổng nằm ở đâu?

Giống trợ lý ngân hàng nghe khách nói "cho tôi xem tài khoản của ông hàng xóm" rồi làm theo. Tool `transactions(customerId, days)` để model tự điền `customerId`, mà câu chat thì ai cũng gõ được: đó là IDOR qua model.

## 2. Viết lại tool thế nào?

```java
@Tool(description = "Giao dịch gần đây của chính người dùng đang đăng nhập")
List<Tx> myTransactions(int days, ToolContext ctx) {
    long userId = (long) ctx.getContext().get("userId");   // lấy từ session, không từ model
    return txService.recent(userId, Math.min(days, 90));
}
```

## 3. Lỗi trả về cũng lộ dữ liệu?

Có. "Không tìm thấy giao dịch 5 của khách Nguyễn Văn A" đã lộ tên. Lỗi trả cho model chỉ nên chung chung, chi tiết ghi vào log.

## Câu hỏi nối tiếp

- **Test thế nào?** Viết case người dùng A cố hỏi dữ liệu của B, mong đợi bị từ chối.
- **Service account admin cho agent được không?** Không; tool nên gọi API bằng quyền của người dùng.
- **Bẫy:** "Ghi vào prompt 'chỉ trả dữ liệu của user hiện tại' là đủ." Prompt không thi hành quyền; kiểm trong code.
