---
title: "Liskov Substitution là gì? Vì sao Square extends Rectangle sai, và còn ví dụ vi phạm nào khác?"
level: mid
access: free
order: 130
tags: [solid, lsp, inheritance]
posts: [solid-voi-vi-du-java, ke-thua-dong-goi-va-da-hinh]
related: [composition-over-inheritance, overloading-vs-overriding-dispatch, srp-and-interface-segregation]
---

## Trả lời ngắn

LSP: mọi chỗ dùng kiểu cha phải dùng được kiểu con mà chương trình vẫn đúng. Lớp con không được đòi hỏi nhiều hơn (precondition chặt hơn), không được hứa ít hơn (postcondition yếu hơn) và phải giữ invariant của cha. `Square extends Rectangle` sai vì `Rectangle` có setter độc lập cho width/height; client đặt width=5, height=4 rồi mong diện tích 20, Square lại cho 16. "Là" trong toán học không bằng "thay thế được về hành vi".

## Giải thích sâu

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16 -> vỡ
}
```

Square/Rectangle **chấp nhận được** khi cả hai bất biến (không setter): `new Square(4)` là một hình chữ nhật 4×4 hợp lệ, mọi hành vi chỉ đọc đều đúng. Vấn đề nằm ở *hành vi thay đổi*, không phải ở quan hệ.

### Ví dụ vi phạm trong backend
- `ReadOnlyRepository implements Repository` nhưng `save()` ném `UnsupportedOperationException` (giống `List.of(...).add()` của JDK — thiết kế được tài liệu hoá nhưng vẫn là dấu hiệu).
- `CachedPriceService` override `getPrice()` trả giá cũ tới 10 phút, trong khi hợp đồng cha hứa giá hiện tại — postcondition yếu hơn.
- `PremiumAccount.withdraw()` đòi thêm OTP (precondition mạnh hơn) — code gọi kiểu `Account` không biết phải truyền.
- Lớp con ném checked/unchecked exception mới mà caller của cha không xử lý.
- `equals` với lớp con thêm field: phá tính đối xứng của hợp đồng `equals`.

### Sửa thế nào
Tách interface theo năng lực (`Readable`, `Writable`), dùng composition, hoặc làm hierarchy bất biến. Kiểm tra LSP thực tế: chạy cùng một bộ contract test (abstract test class) cho mọi implementation.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nhắc "design by contract": pre/postcondition, invariant, history constraint.
- Dấu hiệu nhanh: `instanceof` để xử lý riêng một lớp con trong code dùng kiểu cha.
- Senior: LSP là lý do kế thừa chỉ nên dùng khi is-a đúng về hành vi, không phải về phân loại.
- **Hiểu lầm thường gặp:** "Compile được, override đúng signature là thoả LSP". LSP là về ngữ nghĩa hành vi, compiler không kiểm tra.
