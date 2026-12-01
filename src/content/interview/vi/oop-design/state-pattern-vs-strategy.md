---
title: "State pattern là gì, khác Strategy thế nào? Khi nào enum + switch là đủ?"
level: mid
access: free
order: 530
subtopic: behavioral-patterns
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
---

## Trả lời ngắn

**State**: object đổi **hành vi theo trạng thái hiện tại**, mỗi trạng thái là một class tự xử lý lệnh và **tự quyết bước chuyển** (`PENDING → PAID → SHIPPED`). **Strategy** có cùng cấu trúc (interface + nhiều implementation) nhưng **code gọi chọn thuật toán**, các strategy không biết nhau.

| | State | Strategy |
|---|---|---|
| Ai chọn implementation | chính các trạng thái (chuyển qua lại) | code gọi / cấu hình |
| Các implementation biết nhau? | có, trả về trạng thái kế | không |
| Đổi trong vòng đời object | liên tục | thường cố định mỗi lần gọi |

**3 ý phải nói:**

1. State = **hành vi theo trạng thái + bước chuyển do trạng thái sở hữu**; lệnh sai trạng thái bị từ chối ở một chỗ.
2. Cùng cấu trúc với Strategy, **khác ý đồ**: Strategy do **người gọi chọn**, State **tự chuyển**.
3. Ít trạng thái, ít lệnh: **enum + bảng chuyển hợp lệ** là đủ; Spring Statemachine chỉ khi luồng thật sự phức tạp.

## 1. State pattern trông thế nào?

```java
sealed interface OrderState permits Pending, Paid, Shipped, Cancelled {
    default OrderState pay()    { throw new IllegalStateException("không thể pay"); }
    default OrderState ship()   { throw new IllegalStateException("không thể ship"); }
    default OrderState cancel() { throw new IllegalStateException("không thể huỷ"); }
}
record Pending() implements OrderState {
    public OrderState pay()    { return new Paid(); }
    public OrderState cancel() { return new Cancelled(); }
}
record Paid() implements OrderState { public OrderState ship() { return new Shipped(); } }
record Shipped() implements OrderState {}     // mọi lệnh: lỗi
record Cancelled() implements OrderState {}
```

`Order` chỉ giữ `state` và uỷ quyền: `state = state.pay();`. Thêm trạng thái = thêm class, không sửa `if` ở nhiều nơi.

## 2. Vậy khác Strategy ở đâu?

- Strategy: `ShippingFee` cho GHN hay GHTK do **request quyết định**, chi tiết ở [Strategy pattern trong Spring](/interview/oop-design/strategy-pattern-spring/).
- State: `Pending` **trả về** `Paid`; trạng thái kế do logic nghiệp vụ bên trong quyết định.
- Nhìn class diagram thì giống hệt; phân biệt bằng câu hỏi "**ai chọn implementation tiếp theo?**".

## 3. Khi nào enum + switch là đủ?

Phần lớn backend lưu trạng thái là một cột `status`, logic mỗi trạng thái rất ngắn. Khi đó:

```java
enum Status {
    PENDING, PAID, SHIPPED, CANCELLED;
    private static final Map<Status, Set<Status>> NEXT = Map.of(
        PENDING, Set.of(PAID, CANCELLED), PAID, Set.of(SHIPPED));
    boolean canMoveTo(Status to) { return NEXT.getOrDefault(this, Set.of()).contains(to); }
}
```

- **Enum + bảng chuyển**: vài trạng thái, hành vi khác nhau chủ yếu ở "được phép hay không".
- **State class**: mỗi trạng thái có **hành vi riêng đáng kể** (tính phí, gửi mail, validate khác nhau).
- **Spring Statemachine**: nhiều trạng thái, guard, action, sự kiện, cần persist máy trạng thái; nặng, đa số dự án không cần.

## Câu hỏi nối tiếp

- **Lưu DB thế nào?** Lưu enum `status`; nạp lên thì map enum → object State. Không serialize object State.
- **Hai request cùng chuyển trạng thái?** Dùng optimistic lock (`@Version`) hoặc `UPDATE ... SET status='PAID' WHERE id=? AND status='PENDING'` rồi kiểm số dòng.
- **Sealed interface giúp gì?** `switch` pattern matching trên `sealed` được compiler kiểm đủ nhánh, thêm trạng thái mà quên xử lý là lỗi compile.
- **Bẫy:** "Có State pattern thì không cần kiểm tra đồng thời." State chỉ đúng trong một object; hai instance nạp từ DB vẫn race.
