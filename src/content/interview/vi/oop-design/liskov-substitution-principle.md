---
title: "Liskov Substitution là gì? Vì sao Square extends Rectangle sai, và còn ví dụ vi phạm nào khác?"
level: mid
access: free
order: 240
subtopic: solid
tags: [solid, lsp, inheritance]
posts: [solid-voi-vi-du-java, ke-thua-dong-goi-va-da-hinh]
related: [composition-over-inheritance, overloading-vs-overriding-dispatch, srp-and-interface-segregation]
quiz:
  question: "`Square extends Rectangle`, `setWidth` cũng đổi height. Với `r` là `Square`: `r.setWidth(5); r.setHeight(4);` rồi kỳ vọng `r.area() == 20`. Kết luận?"
  options:
    - "Không sao, vì về toán học hình vuông là hình chữ nhật"
    - "Vi phạm LSP: `Square` phá điều mà code dùng `Rectangle` dựa vào"
    - "Vi phạm OCP, vì phải sửa `Rectangle` để thêm `Square`"
    - "Chỉ test sai; sửa kỳ vọng thành 16 là xong"
  answer: 1
  why: "LSP đòi kiểu con thay được kiểu cha mà chương trình vẫn đúng; `Square` có setter phá hậu điều kiện width, height độc lập của `Rectangle`. \"Là\" trong toán học không bằng thay thế được về hành vi."
---

## Trả lời ngắn

**LSP**: **mọi chỗ dùng kiểu cha phải dùng được kiểu con mà chương trình vẫn đúng**. "Là" trong toán học (hình vuông là hình chữ nhật) **không bằng "thay thế được về hành vi"**.

```mermaid
flowchart TD
  C["Code dùng Rectangle"] --> W["setWidth 5, setHeight 4"]
  W -->|"Rectangle thật"| E["Diện tích 20: đúng"]
  W -->|"thực ra là Square"| S["Diện tích 16: vỡ"]
```

**3 ý phải nói:**

1. LSP: **kiểu con thay được kiểu cha** mà chương trình vẫn đúng.
2. Lớp con **không đòi hỏi nhiều hơn** (precondition), **không hứa ít hơn** (postcondition), **giữ invariant** của cha.
3. Square/Rectangle sai khi có setter, đúng khi bất biến; sửa bằng **tách interface, composition, contract test**.

## 1. Square/Rectangle vỡ thế nào?

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16, vỡ
}
```

Square/Rectangle **chấp nhận được khi cả hai bất biến** (không setter): `new Square(4)` là hình chữ nhật 4×4 hợp lệ, mọi hành vi chỉ đọc đều đúng. Vấn đề nằm ở **hành vi thay đổi**, không ở quan hệ.

## 2. Ba điều kiện của LSP là gì?

| Điều kiện | Lớp con phải | Ví dụ vi phạm |
|---|---|---|
| Precondition | không chặt hơn | `PremiumAccount.withdraw()` đòi thêm OTP |
| Postcondition | không yếu hơn | `CachedPriceService.getPrice()` trả giá cũ tới 10 phút, trong khi cha hứa giá hiện tại |
| Invariant | giữ nguyên | `Square` ép width = height |

## 3. Backend còn vi phạm LSP ở đâu?

- **`ReadOnlyRepository implements Repository`** nhưng `save()` ném `UnsupportedOperationException` (giống `List.of(...).add()` của JDK: có tài liệu hoá nhưng vẫn là dấu hiệu).
- **Lớp con ném exception mới** mà caller của cha không xử lý.
- **`equals` ở lớp con thêm field**: phá tính đối xứng.

## 4. Sửa thế nào?

- **Tách interface theo năng lực**: `Readable`, `Writable`.
- **Composition** thay kế thừa.
- **Hierarchy bất biến**.
- **Kiểm tra thực tế**: chạy cùng một bộ contract test (abstract test class) cho mọi implementation.

## Câu hỏi nối tiếp

- **Dấu hiệu nhanh của vi phạm?** `instanceof` để xử lý riêng một lớp con trong code dùng kiểu cha.
- **Liên quan design by contract?** Pre/postcondition, invariant, history constraint là ngôn ngữ của LSP.
- **Vì sao LSP quan trọng với kế thừa?** Kế thừa chỉ nên dùng khi is-a đúng về hành vi, không phải về phân loại.
- **Bẫy:** "Compile được, override đúng signature là thoả LSP." LSP là về ngữ nghĩa hành vi; compiler không kiểm tra.
