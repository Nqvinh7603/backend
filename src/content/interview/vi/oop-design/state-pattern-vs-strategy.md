---
title: "State pattern là gì, khác Strategy thế nào? Khi nào enum + switch là đủ?"
level: mid
access: pro
order: 530
subtopic: behavioral-patterns
tier: extended
tags: [state, strategy, behavioral-pattern, state-machine]
posts: []
related: [strategy-pattern-spring, template-method-vs-strategy, open-closed-principle]
quiz:
  question: "Đơn hàng `SHIPPED` nhận lệnh `cancel()`. Với State pattern, ai quyết định được huỷ hay không và chuyển sang trạng thái nào?"
  options:
    - "Service gọi `cancel()` chọn object trạng thái mới rồi gán vào đơn"
    - "Spring tự chọn bean trạng thái phù hợp dựa trên cột `status`"
    - "Controller kiểm tra `status` bằng `switch` trước khi gọi service"
    - "Object trạng thái `Shipped`: nó từ chối hoặc trả về trạng thái kế tiếp"
  answer: 3
  why: "Trong State, mỗi trạng thái tự biết hành vi và bước chuyển của nó; đơn hàng chỉ uỷ quyền. Để code gọi tự chọn implementation là Strategy, và `switch` ở controller là rẽ nhánh rải rác."
  wrong:
    - "Để code gọi tự chọn implementation là Strategy. Trong State, trạng thái hiện tại tự quyết bước chuyển."
    - "Spring không có cơ chế tự chọn bean theo giá trị một cột; quy tắc chuyển trạng thái nằm trong code của bạn."
    - "`switch` theo `status` ở controller chính là kiểu rẽ nhánh rải rác mà State sinh ra để thay thế."
---

## Trả lời ngắn

**State**: object đổi **hành vi theo trạng thái hiện tại**; mỗi trạng thái là một class **tự quyết bước chuyển** (`PENDING → PAID → SHIPPED`). **Strategy** cùng cấu trúc nhưng **người gọi chọn thuật toán**.

| | State | Strategy |
|---|---|---|
| Ai chọn implementation | chính các trạng thái (chuyển qua lại) | code gọi / cấu hình |
| Các implementation biết nhau? | có, trả về trạng thái kế | không |
| Đổi trong vòng đời object | liên tục | thường cố định mỗi lần gọi |

**3 ý phải nói:**

1. Trạng thái tự quyết bước chuyển.
2. Strategy do người gọi chọn.
3. Ít trạng thái thì enum là đủ.

## 1. State pattern trông thế nào?

Giống đèn giao thông: đèn đỏ tự biết sau nó là xanh, không ai phải hỏi `if`.

```java
sealed interface OrderState permits Pending, Paid, Shipped, Cancelled {
    default OrderState cancel() { throw new IllegalStateException("không thể huỷ"); }
}
record Pending() implements OrderState { public OrderState cancel() { return new Cancelled(); } }
record Shipped() implements OrderState {}   // cancel(): ném lỗi
```

`Order` chỉ giữ `state` và uỷ quyền: `state = state.cancel();`. Đơn `SHIPPED` thì chính `Shipped` từ chối.

## 2. Khác Strategy ở đâu?

- Strategy: phí ship GHN hay GHTK do **request quyết định**; xem [Strategy pattern trong Spring](https://steelreed.com/interview/oop-design/strategy-pattern-spring/).
- State: `Pending` **trả về** trạng thái kế; logic bên trong quyết định.
- Sơ đồ class giống hệt; hỏi "**ai chọn implementation tiếp theo?**".

## 3. Khi nào enum + switch là đủ?

```java
enum Status { PENDING, PAID, SHIPPED, CANCELLED;
    private static final Map<Status, Set<Status>> NEXT = Map.of(PENDING, Set.of(PAID, CANCELLED), PAID, Set.of(SHIPPED));
    boolean canMoveTo(Status to) { return NEXT.getOrDefault(this, Set.of()).contains(to); } }
```

- **Enum + bảng chuyển**: vài trạng thái, khác nhau chủ yếu ở "được phép hay không".
- **State class**: mỗi trạng thái có hành vi riêng đáng kể.

## Câu hỏi nối tiếp

- **Lưu DB thế nào?** Lưu enum `status`, nạp lên thì map sang object State.
- **Hai request cùng chuyển trạng thái?** `UPDATE ... WHERE id=? AND status='PENDING'` rồi kiểm số dòng, hoặc `@Version`.
- **Bẫy:** "Có State pattern thì không cần lo đồng thời." Hai instance nạp từ DB vẫn tranh nhau.
