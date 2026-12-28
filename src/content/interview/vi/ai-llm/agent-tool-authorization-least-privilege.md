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

Agent làm việc thay người đang chat, nên tool chỉ được làm những gì người đó được phép. Danh tính lấy từ session, đừng để model điền.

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
3. Lời dặn trong prompt không chặn được ai.

## 1. Lỗi IDOR khi model điền `customerId`

Khách 1001 gõ "xem giao dịch của khách 1002", model điền `transactions(customerId=1002, days=30)`. Tool chạy đúng như được gọi, và khách 1001 đọc được sao kê của người khác. Đây là lỗi IDOR quen thuộc, chỉ khác là id đi vòng qua model.

Khi duyệt tool AI viết, soi từng tham số và hỏi: người chat đổi giá trị này thì có chạm được dữ liệu của ai khác không? `customerId` thì có.

## 2. Lấy danh tính từ session qua `ToolContext`

```java
@Tool(description = "Giao dịch gần đây của chính người dùng đang đăng nhập")
List<Tx> myTransactions(int days, ToolContext ctx) {
    long userId = (long) ctx.getContext().get("userId");   // lấy từ session, không từ model
    return txService.recent(userId, Math.min(days, 90));
}
```

Backend đặt `userId` vào `ToolContext` sau khi xác thực session. Model không thấy giá trị này và cũng không sửa được. `days` vẫn do model điền, nên code chặn trần 90 ngày.

Nếu tool gọi sang service khác thì chuyển tiếp token của người dùng để bên kia kiểm quyền thêm lần nữa.

## 3. Thông báo lỗi của tool làm lộ dữ liệu

"Không tìm thấy giao dịch 5 của khách Nguyễn Văn A" đã nói ra một cái tên, và model có thể chép lại cho người đang chat. Trả cho model một câu chung như "không tìm thấy giao dịch", chi tiết thì ghi vào log.

## Câu hỏi nối tiếp

- **Test chỗ này thế nào?** Đăng nhập là A, hỏi về B, đòi kết quả không có dòng nào của B.
- **Cho agent một service account admin được không?** Không nên. Một câu chat khéo là dùng được cả quyền admin.
- **Bẫy:** Ghi "chỉ trả dữ liệu của user hiện tại" vào system prompt rồi yên tâm. Người dùng có thể dụ model bỏ qua câu đó, còn `WHERE user_id = ?` thì không.
